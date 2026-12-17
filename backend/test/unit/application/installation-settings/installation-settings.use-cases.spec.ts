import { beforeEach, describe, expect, it } from 'vitest';

import { InstallationSettingsUseCases } from '@application/installation-settings';
import type {
  LiveConfiguration,
  RemoveOutcome,
  SettingsTrail,
  StoredSettings,
  StoreOutcome,
} from '@application/installation-settings';
import type { RecordAuditEventCommand } from '@application/audit';
import { ConfiguredOperators } from '@application/auth';
import { UserId } from '@domain/auth';
import {
  InstallationSettingChangedError,
  InstallationSettingFileOnlyError,
  InstallationSettingInvalidError,
  InstallationSettingNotFoundError,
  InstallationSettingOperatorRequiredError,
  InstallationSettingPreconditionError,
  InstallationSettingTrailUnavailableError,
  NOTHING_STORED,
  SETTING_VALUE_MAX_LENGTH,
  SETTINGS_TRAIL_RETRY_AFTER_SECONDS,
} from '@domain/installation-settings';
import type {
  SettingDefinition,
  SettingProblem,
  StoredSetting,
} from '@domain/installation-settings';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { aSettingDefinition } from '../../../support/builders/installation-setting.builder';

/** Runs `act` as a caller awaiting it would: a refusal thrown before the first await is a rejection. */
const attempt = async <T>(act: () => Promise<T>): Promise<T> => act();

/** What `act` rejected with. */
const failureOf = (act: () => Promise<unknown>): Promise<unknown> =>
  attempt(act).catch((caught: unknown) => caught);

const OPERATOR = UserId.create('auth|operator');
const SOMEBODY = UserId.create('auth|somebody');
const NOW = new Date('2026-12-17T12:00:00.000Z');

const RUNS = aSettingDefinition();
const AUDIENCE = aSettingDefinition({
  key: 'OIDC_AUDIENCE',
  id: 'oidcAudience',
  group: 'openidConnect',
  apply: 'restart',
  kind: 'text',
  min: null,
  max: null,
  codeDefault: null,
});
const DATABASE = aSettingDefinition({
  key: 'DATABASE_URL',
  id: 'databaseUrl',
  group: 'postgresql',
  apply: 'file',
  fileReason: 'database',
  secret: true,
  kind: 'text',
});

/** `installation_settings`, in memory: each write a new revision, each named revision checked. */
class InMemoryStoredSettings implements StoredSettings {
  readonly rows = new Map<string, StoredSetting>();
  private next = 0;
  /** What a write or a removal does instead, once — another change that got there first. */
  interloper: (() => void) | null = null;

  all(): Promise<StoredSetting[]> {
    return Promise.resolve([...this.rows.values()]);
  }

  write(
    change: {
      readonly key: string;
      readonly value: string;
      readonly by: string;
      readonly at: Date;
    },
    revision: string,
  ): Promise<StoreOutcome> {
    this.interfere();
    const current = this.rows.get(change.key)?.revision ?? NOTHING_STORED;
    if (current !== revision) {
      return Promise.resolve({ kind: 'changed', revision: current });
    }
    this.next += 1;
    const row = {
      key: change.key,
      value: change.value,
      revision: `rev-${this.next}`,
      updatedAt: change.at,
      updatedBy: change.by,
    };
    this.rows.set(change.key, row);
    return Promise.resolve({ kind: 'written', row });
  }

  remove(key: string, revision: string): Promise<RemoveOutcome> {
    this.interfere();
    const current = this.rows.get(key)?.revision ?? NOTHING_STORED;
    if (current !== revision) {
      return Promise.resolve({ kind: 'changed', revision: current });
    }
    this.rows.delete(key);
    return Promise.resolve('removed');
  }

  /** Puts a row as a boot found it. */
  seed(key: string, value: string): StoredSetting {
    this.next += 1;
    const row = {
      key,
      value,
      revision: `rev-${this.next}`,
      updatedAt: NOW,
      updatedBy: 'auth|before',
    };
    this.rows.set(key, row);
    return row;
  }

  private interfere(): void {
    const interloper = this.interloper;
    this.interloper = null;
    interloper?.();
  }
}

/** The configuration of the process, as the use cases see it — every call recorded. */
class FakeLiveConfiguration implements LiveConfiguration {
  tableIgnored = false;
  readonly commandLine: Record<string, string> = {};
  readonly environment: Record<string, string> = {};
  readonly inEffect: Record<string, string> = {};
  readonly rejected = new Map<string, string>();
  readonly applied: Record<string, string>[] = [];
  readonly cleared: string[] = [];
  readonly checked: { stored: Record<string, string>; key: string }[] = [];
  problems: (stored: Readonly<Record<string, string>>, key: string) => SettingProblem | null = () =>
    null;

  commandLineOf(key: string): string | undefined {
    return this.commandLine[key];
  }

  environmentOf(key: string): string | undefined {
    return this.environment[key];
  }

  inEffectOf(key: string): string | undefined {
    return this.inEffect[key];
  }

  rejectedAtBootOf(key: string): string | null {
    return this.rejected.get(key) ?? null;
  }

  problemOf(stored: Readonly<Record<string, string>>, key: string): SettingProblem | null {
    this.checked.push({ stored: { ...stored }, key });
    return this.problems(stored, key);
  }

  applyRuntime(stored: Readonly<Record<string, string>>): void {
    this.applied.push({ ...stored });
    if (!this.tableIgnored) {
      for (const [key, value] of Object.entries(stored)) {
        this.inEffect[key] = value;
      }
    }
  }

  clearRejection(key: string): void {
    this.cleared.push(key);
    this.rejected.delete(key);
  }
}

/** The trail: what it recorded, or the failure it answers with. */
class FakeTrail implements SettingsTrail {
  readonly recorded: RecordAuditEventCommand[] = [];
  failure: Error | null = null;

  execute(command: RecordAuditEventCommand): Promise<string> {
    if (this.failure !== null) {
      return Promise.reject(this.failure);
    }
    this.recorded.push(command);
    return Promise.resolve(`audit-${this.recorded.length}`);
  }
}

describe('the configuration of the installation on the screen (ADR-033)', () => {
  let store: InMemoryStoredSettings;
  let live: FakeLiveConfiguration;
  let trail: FakeTrail;
  let useCases: InstallationSettingsUseCases;

  const build = (definitions: readonly SettingDefinition[] = [RUNS, AUDIENCE, DATABASE]) =>
    new InstallationSettingsUseCases(
      { definitions },
      store,
      live,
      trail,
      new ConfiguredOperators([OPERATOR.value]),
      new FixedClock(NOW),
    );

  beforeEach(() => {
    store = new InMemoryStoredSettings();
    live = new FakeLiveConfiguration();
    trail = new FakeTrail();
    live.environment['RC_WORKFLOW_MAX_RUNS_PER_HOUR'] = '60';
    live.inEffect['RC_WORKFLOW_MAX_RUNS_PER_HOUR'] = '60';
    live.environment['OIDC_AUDIENCE'] = 'old';
    live.inEffect['OIDC_AUDIENCE'] = 'old';
    live.environment['DATABASE_URL'] = 'postgres://u:p@h/db';
    live.inEffect['DATABASE_URL'] = 'postgres://u:p@h/db';
    useCases = build();
  });

  describe('reading the list', () => {
    it('shows everybody every variable, in the order of the catalogue, without the right to change — S-18, S-25', async () => {
      const view = await useCases.list(SOMEBODY);

      expect(view.canEdit).toBe(false);
      expect(view.settings.map((each) => each.definition.key)).toEqual([
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        'OIDC_AUDIENCE',
        'DATABASE_URL',
      ]);
    });

    it('tells an operator they may change it — S-19', async () => {
      expect((await useCases.list(OPERATOR)).canEdit).toBe(true);
    });

    it('counts the restart values waiting for the next boot — S-23', async () => {
      store.seed('OIDC_AUDIENCE', 'new');
      store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30');

      const view = await useCases.list(OPERATOR);

      expect(view.pendingRestart).toBe(1);
      expect(view.settings[1]).toMatchObject({
        pending: true,
        storedValue: 'new',
        effectiveValue: 'old',
      });
    });

    it('says the table is ignored under --env-only — S-80', async () => {
      live.tableIgnored = true;

      expect((await useCases.list(OPERATOR)).tableIgnored).toBe(true);
    });

    it('keeps the value of a secret in the backend — S-22', async () => {
      const view = await useCases.list(OPERATOR);

      expect(view.settings[2]).toMatchObject({
        environmentValue: null,
        effectiveValue: null,
        secretSet: true,
      });
    });

    it('shows a value refused at boot with the reason — S-12', async () => {
      store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '0');
      live.rejected.set('RC_WORKFLOW_MAX_RUNS_PER_HOUR', 'invalid');

      expect((await useCases.list(OPERATOR)).settings[0]).toMatchObject({
        rejectedAtBoot: 'invalid',
        source: 'environment',
      });
    });
  });

  describe('who may change, and what', () => {
    it.each([
      [
        'change',
        () => useCases.change(SOMEBODY, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30', NOTHING_STORED),
      ],
      ['reset', () => useCases.reset(SOMEBODY, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', NOTHING_STORED)],
    ])('refuses a %s from somebody who is not an operator — S-28, S-51', async (_case, act) => {
      await expect(attempt(act)).rejects.toMatchObject({
        code: 'FORBIDDEN',
        messageKey: 'installationSettings.error.operatorRequired',
      });
      await expect(attempt(act)).rejects.toBeInstanceOf(InstallationSettingOperatorRequiredError);
      expect(store.rows.size).toBe(0);
      expect(trail.recorded).toHaveLength(0);
    });

    it.each([
      ['change', () => useCases.change(OPERATOR, 'RC_NOPE', '1', NOTHING_STORED)],
      ['reset', () => useCases.reset(OPERATOR, 'RC_NOPE', NOTHING_STORED)],
    ])('refuses a %s of a variable nobody declared — S-29, S-53', async (_case, act) => {
      const error = await failureOf(act);

      expect(error).toBeInstanceOf(InstallationSettingNotFoundError);
      expect(error).toMatchObject({
        code: 'INSTALLATION_SETTING_NOT_FOUND',
        params: { key: 'RC_NOPE' },
      });
    });

    it('refuses a variable the environment alone sets, with the reason — S-30', async () => {
      const error = await failureOf(() =>
        useCases.change(OPERATOR, 'DATABASE_URL', 'postgres://x', NOTHING_STORED),
      );

      expect(error).toBeInstanceOf(InstallationSettingFileOnlyError);
      expect(error).toMatchObject({
        code: 'INSTALLATION_SETTING_FILE_ONLY',
        params: { key: 'DATABASE_URL', reason: 'database' },
      });
      expect(JSON.stringify(error)).not.toContain('postgres://x');
    });

    it.each([null, '', '*'])(
      'refuses a change naming no revision (%s) — S-31, S-52',
      async (revision) => {
        await expect(
          attempt(() => useCases.change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30', revision)),
        ).rejects.toBeInstanceOf(InstallationSettingPreconditionError);
        await expect(
          attempt(() => useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', revision)),
        ).rejects.toMatchObject({
          code: 'PRECONDITION_REQUIRED',
          params: { key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR' },
        });
      },
    );
  });

  describe('storing a value', () => {
    it('stores a runtime, records it first, and puts it in force at once — S-26, S-43', async () => {
      const state = await useCases.change(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        '30',
        NOTHING_STORED,
      );

      expect(state).toMatchObject({
        source: 'database',
        storedValue: '30',
        effectiveValue: '30',
        pending: false,
      });
      expect(state.revision).not.toBe(NOTHING_STORED);
      expect(live.applied).toEqual([{ RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' }]);
      expect(trail.recorded).toEqual([
        {
          userId: OPERATOR,
          kind: 'installationSetting.changed',
          subjectId: 'installation',
          subjectLabel: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
          details: { key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', apply: 'runtime', from: '60', to: '30' },
          at: NOW,
        },
      ]);
    });

    it('stores a restart and leaves the value in use alone — S-27', async () => {
      const state = await useCases.change(OPERATOR, 'OIDC_AUDIENCE', 'new', NOTHING_STORED);

      expect(state).toMatchObject({ pending: true, storedValue: 'new', effectiveValue: 'old' });
      expect(live.applied).toHaveLength(0);
      expect(live.cleared).toEqual(['OIDC_AUDIENCE']);
    });

    it('records the stored value as the one before, when there is one — S-43', async () => {
      const row = store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30');

      await useCases.change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '40', row.revision);

      expect(trail.recorded[0]?.details).toMatchObject({ from: '30', to: '40' });
    });

    it('records null as the one before when nothing was in force — S-43', async () => {
      delete live.inEffect['OIDC_AUDIENCE'];

      await useCases.change(OPERATOR, 'OIDC_AUDIENCE', 'new', NOTHING_STORED);

      expect(trail.recorded[0]?.details).toMatchObject({ from: null, to: 'new' });
    });

    it('stores the value trimmed — S-40', async () => {
      const state = await useCases.change(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        '  30 \n',
        NOTHING_STORED,
      );

      expect(state.storedValue).toBe('30');
      expect(store.rows.get('RC_WORKFLOW_MAX_RUNS_PER_HOUR')?.value).toBe('30');
    });

    it(`accepts a value of exactly ${SETTING_VALUE_MAX_LENGTH} units — S-41`, async () => {
      const value = 'a'.repeat(SETTING_VALUE_MAX_LENGTH);

      await expect(
        useCases.change(OPERATOR, 'OIDC_AUDIENCE', value, NOTHING_STORED),
      ).resolves.toMatchObject({
        storedValue: value,
      });
    });

    it(`refuses a value over ${SETTING_VALUE_MAX_LENGTH} units before asking the validator — S-41`, async () => {
      const error = await useCases
        .change(OPERATOR, 'OIDC_AUDIENCE', 'a'.repeat(SETTING_VALUE_MAX_LENGTH + 1), NOTHING_STORED)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(InstallationSettingInvalidError);
      expect(error).toMatchObject({
        code: 'INSTALLATION_SETTING_INVALID',
        params: { key: 'OIDC_AUDIENCE', rule: 'max', max: SETTING_VALUE_MAX_LENGTH },
        problem: { rule: 'max', max: SETTING_VALUE_MAX_LENGTH },
      });
      expect(live.checked).toHaveLength(0);
      expect(store.rows.size).toBe(0);
    });

    it.each<[string, SettingProblem]>([
      ['min — S-34', { rule: 'min', min: 1 }],
      ['max — S-34', { rule: 'max', max: 1000 }],
      ['format — S-35', { rule: 'format' }],
      ['option — S-36', { rule: 'option' }],
      ['relation — S-37', { rule: 'relation', related: 'RC_PERMISSION_RULE_MAX_LIFETIME_MS' }],
    ])(
      'refuses what the validator refuses, stores and records nothing: %s',
      async (_case, problem) => {
        live.problems = () => problem;

        const error = await useCases
          .change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '5000', NOTHING_STORED)
          .catch((caught: unknown) => caught);

        expect(error).toBeInstanceOf(InstallationSettingInvalidError);
        expect(error).toMatchObject({
          params: { key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', ...problem },
        });
        expect(store.rows.size).toBe(0);
        expect(trail.recorded).toHaveLength(0);
        expect(live.applied).toHaveLength(0);
      },
    );

    it('asks the validator with the other stored values and the new one — S-60', async () => {
      store.seed('OIDC_AUDIENCE', 'new');

      await useCases.change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30', NOTHING_STORED);

      expect(live.checked).toEqual([
        {
          stored: { OIDC_AUDIENCE: 'new', RC_WORKFLOW_MAX_RUNS_PER_HOUR: '30' },
          key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        },
      ]);
    });

    it('stores the same value twice once: the revision stays, the trail gets one line — S-45', async () => {
      const first = await useCases.change(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        '30',
        NOTHING_STORED,
      );
      const second = await useCases.change(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        ' 30 ',
        first.revision,
      );

      expect(second.revision).toBe(first.revision);
      expect(trail.recorded).toHaveLength(1);
      expect(live.applied).toHaveLength(1);
    });

    it('stores a value equal to the environment as a row of its own — S-46', async () => {
      const state = await useCases.change(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        '60',
        NOTHING_STORED,
      );

      expect(state.source).toBe('database');
      expect(store.rows.has('RC_WORKFLOW_MAX_RUNS_PER_HOUR')).toBe(true);
    });

    it('stores nothing and puts nothing in force when the trail is down — S-42', async () => {
      const down = new Error('connection refused');
      trail.failure = down;

      const error = await useCases
        .change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30', NOTHING_STORED)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(InstallationSettingTrailUnavailableError);
      expect(error).toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
        cause: down,
        params: { retryAfterSeconds: SETTINGS_TRAIL_RETRY_AFTER_SECONDS },
      });
      expect(store.rows.size).toBe(0);
      expect(live.applied).toHaveLength(0);
      expect(live.cleared).toHaveLength(0);
    });

    it('tells the revision another change reached first, and applies nothing — S-57', async () => {
      store.interloper = () => store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '99');

      const error = await useCases
        .change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30', NOTHING_STORED)
        .catch((caught: unknown) => caught);

      expect(error).toBeInstanceOf(InstallationSettingChangedError);
      expect(error).toMatchObject({
        code: 'INSTALLATION_SETTING_CHANGED',
        params: { key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', revision: 'rev-1' },
      });
      expect(live.applied).toHaveLength(0);
    });

    it('refuses a write naming a revision the row is no longer at — S-57', async () => {
      store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30');

      await expect(
        useCases.change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '40', 'rev-stale'),
      ).rejects.toMatchObject({
        code: 'INSTALLATION_SETTING_CHANGED',
        params: { revision: 'rev-1' },
      });
    });

    it('forgets the refusal at boot once the row is replaced — S-56', async () => {
      const row = store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '0');
      live.rejected.set('RC_WORKFLOW_MAX_RUNS_PER_HOUR', 'invalid');

      const state = await useCases.change(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        '30',
        row.revision,
      );

      expect(state.rejectedAtBoot).toBeNull();
      expect(live.cleared).toEqual(['RC_WORKFLOW_MAX_RUNS_PER_HOUR']);
    });

    it('stores a runtime under --env-only and leaves it out of force — S-81', async () => {
      live.tableIgnored = true;

      const state = await useCases.change(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        '30',
        NOTHING_STORED,
      );

      expect(state).toMatchObject({
        shadowedBy: 'envOnly',
        effectiveValue: '60',
        storedValue: '30',
      });
    });

    it('stores a value the command line sets and leaves it out of force — S-132', async () => {
      live.commandLine['RC_WORKFLOW_MAX_RUNS_PER_HOUR'] = '7';
      live.inEffect['RC_WORKFLOW_MAX_RUNS_PER_HOUR'] = '7';

      const state = await useCases.change(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        '30',
        NOTHING_STORED,
      );

      expect(state).toMatchObject({
        shadowedBy: 'commandLine',
        source: 'commandLine',
        storedValue: '30',
      });
    });
  });

  describe('changes one after the other — S-60', () => {
    it('checks the second change against the first one already stored', async () => {
      live.problems = (stored) =>
        stored['RC_WORKFLOW_MAX_RUNS_PER_HOUR'] === '30' && stored['OIDC_AUDIENCE'] === 'new'
          ? { rule: 'relation', related: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR' }
          : null;

      const outcomes = await Promise.allSettled([
        useCases.change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30', NOTHING_STORED),
        useCases.change(OPERATOR, 'OIDC_AUDIENCE', 'new', NOTHING_STORED),
      ]);

      expect(outcomes.map((outcome) => outcome.status)).toEqual(['fulfilled', 'rejected']);
      expect([...store.rows.keys()]).toEqual(['RC_WORKFLOW_MAX_RUNS_PER_HOUR']);
    });

    it('goes on after a change that failed — S-59', async () => {
      const outcomes = await Promise.allSettled([
        useCases.change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30', 'rev-stale'),
        useCases.change(OPERATOR, 'OIDC_AUDIENCE', 'new', NOTHING_STORED),
      ]);

      expect(outcomes.map((outcome) => outcome.status)).toEqual(['rejected', 'fulfilled']);
    });
  });

  describe('restoring the environment', () => {
    it('removes a runtime row and puts the environment back in force — S-47, S-78', async () => {
      await useCases.change(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30', NOTHING_STORED);
      const row = store.rows.get('RC_WORKFLOW_MAX_RUNS_PER_HOUR');

      const state = await useCases.reset(
        OPERATOR,
        'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
        row?.revision ?? '',
      );

      expect(store.rows.size).toBe(0);
      expect(live.applied.at(-1)).toEqual({});
      expect(state).toMatchObject({
        source: 'environment',
        revision: NOTHING_STORED,
        storedValue: null,
      });
      expect(trail.recorded.at(-1)).toMatchObject({
        kind: 'installationSetting.reset',
        details: { key: 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', apply: 'runtime', from: '30', to: null },
      });
    });

    it('keeps the other stored values in force when one is restored', async () => {
      store.seed('OIDC_AUDIENCE', 'new');
      const row = store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30');

      await useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', row.revision);

      expect(live.applied).toEqual([{ OIDC_AUDIENCE: 'new' }]);
    });

    it('removes a restart row without touching the value in use — S-48', async () => {
      const row = store.seed('OIDC_AUDIENCE', 'new');

      await useCases.reset(OPERATOR, 'OIDC_AUDIENCE', row.revision);

      expect(live.applied).toHaveLength(0);
      expect(store.rows.size).toBe(0);
    });

    it('answers the same with nothing stored, and records nothing — S-49, S-50', async () => {
      const first = await useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', NOTHING_STORED);
      const second = await useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', 'whatever');

      expect(second).toEqual(first);
      expect(trail.recorded).toHaveLength(0);
      expect(live.applied).toHaveLength(0);
    });

    it('falls back to the code default when the environment says nothing — S-55', async () => {
      delete live.environment['RC_WORKFLOW_MAX_RUNS_PER_HOUR'];
      const row = store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30');

      const state = await useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', row.revision);

      expect(state.source).toBe('default');
    });

    it('removes a row refused at boot and forgets the refusal — S-56', async () => {
      const row = store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '0');
      live.rejected.set('RC_WORKFLOW_MAX_RUNS_PER_HOUR', 'invalid');

      const state = await useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', row.revision);

      expect(state.rejectedAtBoot).toBeNull();
      expect(store.rows.size).toBe(0);
    });

    it('refuses a revision the row is no longer at, before the trail — S-58', async () => {
      store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30');

      await expect(
        useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', 'rev-stale'),
      ).rejects.toMatchObject({
        code: 'INSTALLATION_SETTING_CHANGED',
        params: { revision: 'rev-1' },
      });
      expect(trail.recorded).toHaveLength(0);
    });

    it('tells the revision a change that slipped in between reached — S-58', async () => {
      const row = store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30');
      store.interloper = () => store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '99');

      await expect(
        useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', row.revision),
      ).rejects.toMatchObject({
        code: 'INSTALLATION_SETTING_CHANGED',
        params: { revision: 'rev-2' },
      });
      expect(live.applied).toHaveLength(0);
    });

    it('keeps the row when the trail is down — S-54', async () => {
      const row = store.seed('RC_WORKFLOW_MAX_RUNS_PER_HOUR', '30');
      trail.failure = new Error('down');

      await expect(
        useCases.reset(OPERATOR, 'RC_WORKFLOW_MAX_RUNS_PER_HOUR', row.revision),
      ).rejects.toBeInstanceOf(InstallationSettingTrailUnavailableError);
      expect(store.rows.get('RC_WORKFLOW_MAX_RUNS_PER_HOUR')?.value).toBe('30');
      expect(live.applied).toHaveLength(0);
    });
  });
});
