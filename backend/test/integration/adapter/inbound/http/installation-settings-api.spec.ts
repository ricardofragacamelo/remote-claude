import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import type { InstallationSetting, InstallationSettingsPayload } from '@remote-claude/contracts';

import { RecordAuditEventUseCase } from '@application/audit';
import { SessionRegistry } from '@application/session';
import { APP_CONFIG } from '@infra/config/environment';
import type { AppConfig } from '@infra/config/environment';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

/** Somebody signed in who does not operate the installation. */
const SOMEBODY = 'auth|somebody';

/** One operator, and the backend born at `info`, so a change of `LOG_LEVEL` is visible. */
const SETTINGS_ENVIRONMENT = { RC_OPERATOR_SUBS: SUBJECT, LOG_LEVEL: 'info' };

/** A `runtime` variable with nothing else depending on it. */
const RUNTIME = 'RC_WORKFLOW_MAX_RUNS_PER_HOUR';
/** A `restart` variable the suite environment sets to 5000. */
const RESTART = 'RC_FILES_TREE_MAX_ENTRIES';

type Row = {
  kind: string;
  user_id: string;
  subject_id: string;
  subject_label: string;
  details: unknown;
};

/**
 * The configuration of the installation on the screen (ADR-033), against the real application — the
 * guard, the pipe, the filter, the trail and the table in a real PostgreSQL — and the configuration
 * in force changing under it.
 */
describe('the routes of the configuration of the installation', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let operator: string;
  let somebody: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(
      database.url,
      identity,
      (builder) => builder,
      writeTestAllowlist([SUBJECT, SOMEBODY]),
      SETTINGS_ENVIRONMENT,
    );
    operator = await identity.accessToken({ subject: SUBJECT });
    somebody = await identity.accessToken({ subject: SOMEBODY });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  const http = () => request(harness.app.getHttpServer());
  const as = (token: string) => ({ authorization: `Bearer ${token}` });
  const config = (): AppConfig => harness.app.get<AppConfig>(APP_CONFIG);
  const db = () => harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;

  const list = async (token: string = operator): Promise<InstallationSettingsPayload> => {
    const response = await http().get('/installation-settings').set(as(token)).expect(200);
    return response.body as InstallationSettingsPayload;
  };
  const setting = async (key: string): Promise<InstallationSetting> => {
    const found = (await list()).settings.find((each) => each.key === key);
    if (found === undefined) {
      throw new Error(`${key} is not on the list`);
    }
    return found;
  };
  const put = (key: string, body: unknown, revision: string | null, token: string = operator) => {
    const call = http().put(`/installation-settings/${key}`).set(as(token));
    return (revision === null ? call : call.set('If-Match', revision)).send(body as object);
  };
  const change = async (key: string, value: string): Promise<InstallationSetting> =>
    (await put(key, { value }, (await setting(key)).revision).expect(200))
      .body as InstallationSetting;
  const reset = (key: string, revision: string | null, token: string = operator) => {
    const call = http().delete(`/installation-settings/${key}`).set(as(token));
    return revision === null ? call : call.set('If-Match', revision);
  };
  const trail = async (kind: string): Promise<Row[]> =>
    (
      await db().execute<Row>(
        sql`SELECT kind, user_id, subject_id, subject_label, details FROM audit_events WHERE kind = ${kind} AND at >= ${since} ORDER BY at, id`,
      )
    ).rows;
  const storedRows = async (): Promise<number> =>
    Number(
      (await db().execute<{ n: string }>(sql`SELECT count(*) AS n FROM installation_settings`))
        .rows[0]?.n,
    );

  // The trail takes no DELETE: each test reads the facts written since it started.
  let since = new Date();
  beforeEach(() => {
    since = new Date();
  });

  // Through the route, so the values put in force go back to the environment's as well.
  afterEach(async () => {
    for (const each of (await list()).settings) {
      if (each.revision !== '0') {
        await reset(each.key, each.revision).expect(200);
      }
    }
  });

  describe('who may read and change', () => {
    it.each([
      ['get', '/installation-settings'],
      ['put', `/installation-settings/${RUNTIME}`],
      ['delete', `/installation-settings/${RUNTIME}`],
    ] as const)('%s %s without a credential is 401 — S-20', async (method, path) => {
      const response = await http()[method](path).set('If-Match', '0').send({ value: '1' });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('somebody who is not an operator reads the whole list, read only — S-18', async () => {
      const view = await list(somebody);

      expect(view.canEdit).toBe(false);
      expect(view.tableIgnored).toBe(false);
      expect(view.settings.length).toBeGreaterThan(100);
      expect(view.groups[0]).toEqual({ id: 'portsOfTheLocalStack', engine: null });
    });

    it('the operator reads it with canEdit — S-19', async () => {
      const view = await list();

      expect(view.canEdit).toBe(true);
      expect(view.pendingRestart).toBe(0);
      expect(view.settings.find((each) => each.key === RUNTIME)).toMatchObject({
        apply: 'runtime',
        kind: 'number',
        min: '1',
        max: '10000',
        codeDefault: '60',
        source: 'default',
        revision: '0',
      });
      expect(view.settings.find((each) => each.key === 'LOG_LEVEL')).toMatchObject({
        source: 'environment',
        environmentValue: 'info',
        effectiveValue: 'info',
      });
    });

    it('a secret says whether it is set, never its value — S-22', async () => {
      const secret = await setting('DATABASE_URL');

      expect(secret).toMatchObject({
        secret: true,
        apply: 'file',
        fileReason: 'database',
        environmentValue: null,
        effectiveValue: null,
        storedValue: null,
        commandLineValue: null,
        codeDefault: null,
        secretSet: true,
      });
      const body = JSON.stringify(await list(somebody));
      expect(body).not.toContain(database.url);
    });

    it('somebody who is not an operator may not change — S-28', async () => {
      const response = await put(RUNTIME, { value: '7' }, '0', somebody);

      expect(response.status).toBe(403);
      expect(response.body.error).toMatchObject({
        code: 'FORBIDDEN',
        messageKey: 'installationSettings.error.operatorRequired',
      });
      expect(await storedRows()).toBe(0);
    });

    it('nor restore — S-51', async () => {
      const response = await reset(RUNTIME, '0', somebody);

      expect(response.status).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    });
  });

  describe('changing a value', () => {
    it('a `runtime` value is stored and in force at once — S-26, S-43', async () => {
      const response = await put(RUNTIME, { value: '7' }, '0');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        key: RUNTIME,
        storedValue: '7',
        effectiveValue: '7',
        source: 'database',
        pending: false,
        updatedBy: SUBJECT,
      });
      expect(response.body.revision).not.toBe('0');
      expect(config().workflow.ceilings.maxRunsPerHour).toBe(7);
      expect(await trail('installationSetting.changed')).toEqual([
        {
          kind: 'installationSetting.changed',
          user_id: SUBJECT,
          subject_id: 'installation',
          subject_label: RUNTIME,
          details: { key: RUNTIME, apply: 'runtime', from: null, to: '7' },
        },
      ]);
    });

    it('the trail carries the value before when there was one — S-43', async () => {
      await change(RUNTIME, '7');
      await change(RUNTIME, '8');

      const facts = await trail('installationSetting.changed');
      expect(facts.map((fact) => fact.details)).toEqual([
        { key: RUNTIME, apply: 'runtime', from: null, to: '7' },
        { key: RUNTIME, apply: 'runtime', from: '7', to: '8' },
      ]);
    });

    it('a `restart` value is stored and waits for the next boot — S-23, S-27', async () => {
      const response = await put(RESTART, { value: '6000' }, '0');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        apply: 'restart',
        storedValue: '6000',
        effectiveValue: '5000',
        environmentValue: '5000',
        source: 'database',
        pending: true,
      });
      expect(config().files.treeEntries).toBe(5000);
      expect((await list()).pendingRestart).toBe(1);
    });

    it('a variable no catalogue has is 404 — S-29', async () => {
      const response = await put('RC_NO_SUCH_THING', { value: '1' }, '0');

      expect(response.status).toBe(404);
      expect(response.body.error).toMatchObject({
        code: 'INSTALLATION_SETTING_NOT_FOUND',
        params: { key: 'RC_NO_SUCH_THING' },
      });
    });

    it.each([
      ['DATABASE_URL', 'database'],
      ['RC_OPERATOR_SUBS', 'authority'],
    ])('%s is set by the environment alone — S-30', async (key, reason) => {
      const response = await put(key, { value: 'x' }, '0');

      expect(response.status).toBe(422);
      expect(response.body.error).toMatchObject({
        code: 'INSTALLATION_SETTING_FILE_ONLY',
        params: { key, reason },
      });
      expect(await storedRows()).toBe(0);
    });

    it.each([null, '', '*'])('a write naming no revision (%j) is 428 — S-31', async (revision) => {
      const response = await put(RUNTIME, { value: '7' }, revision);

      expect(response.status).toBe(428);
      expect(response.body.error.code).toBe('PRECONDITION_REQUIRED');
      expect(await storedRows()).toBe(0);
    });

    it('takes a revision quoted as an entity tag — S-26', async () => {
      const response = await put(RUNTIME, { value: '7' }, 'W/"0"');

      expect(response.status).toBe(200);
      expect(response.body.storedValue).toBe('7');
    });

    it.each([{}, { value: 7 }, { value: '7', extra: true }, { value: null }])(
      'a body that is not { value: string } is 400 (%j) — S-32',
      async (body) => {
        const response = await put(RUNTIME, body, '0');

        expect(response.status).toBe(400);
        expect(response.body.error.code).toBe('INVALID_INPUT');
      },
    );

    it('a value over 4096 characters is refused before anything is stored — S-41', async () => {
      const response = await put('RC_SESSION_DEFAULT_MODEL', { value: 'x'.repeat(4097) }, '0');

      expect(response.status).toBe(422);
      expect(response.body.error.code).toBe('INSTALLATION_SETTING_INVALID');
      expect(response.body.error.params).toMatchObject({ rule: 'max', max: 4096 });
      expect(await storedRows()).toBe(0);
    });

    it.each([
      ['RC_SESSION_MAX_CONCURRENT', '0', { rule: 'min', min: 1 }],
      ['RC_SESSION_MAX_CONCURRENT', '101', { rule: 'max', max: 100 }],
      ['RC_SESSION_MAX_CONCURRENT', '', { rule: 'format' }],
      ['RC_WORKFLOW_MAX_TIMEOUT', '48x', { rule: 'format' }],
      ['LOG_LEVEL', 'loud', { rule: 'option' }],
      [
        'RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS',
        '90000000',
        { rule: 'relation', related: 'RC_PERMISSION_RULE_MAX_LIFETIME_MS' },
      ],
    ])(
      '%s=%j is refused by the validator with its rule — S-34…S-37, S-39',
      async (key, value, params) => {
        const response = await put(key, { value }, '0');

        expect(response.status).toBe(422);
        expect(response.body.error).toMatchObject({
          code: 'INSTALLATION_SETTING_INVALID',
          messageKey: 'installationSettings.error.invalid',
          params: { key, ...params },
        });
        expect(await storedRows()).toBe(0);
        expect(await trail('installationSetting.changed')).toEqual([]);
      },
    );

    it('"" on a ceiling that takes it means none — S-38', async () => {
      await change('RC_WORKFLOW_MAX_COST_USD', '5');
      expect(config().workflow.ceilings.maxCostUsd).toBe(5);

      const stored = await change('RC_WORKFLOW_MAX_COST_USD', '');

      expect(stored).toMatchObject({ storedValue: '', effectiveValue: '', source: 'database' });
      expect(config().workflow.ceilings.maxCostUsd).toBeNull();
    });

    it('a value with spaces around is stored trimmed — S-40', async () => {
      const stored = await change(RUNTIME, '  9  ');

      expect(stored.storedValue).toBe('9');
      expect(config().workflow.ceilings.maxRunsPerHour).toBe(9);
    });

    it('the same value again changes nothing: same revision, one fact — S-45', async () => {
      const first = await change(RUNTIME, '7');

      const again = await put(RUNTIME, { value: '7' }, first.revision).expect(200);

      expect(again.body.revision).toBe(first.revision);
      expect(await trail('installationSetting.changed')).toHaveLength(1);
    });

    it('the value of the environment, stored, is a row of its own — S-46', async () => {
      const stored = await change('RC_SESSION_MAX_TURNS', '100');

      expect(stored).toMatchObject({
        environmentValue: '100',
        storedValue: '100',
        source: 'database',
      });
    });

    it('no fact, no change: the trail down is 503, nothing stored, nothing applied — S-42', async () => {
      const recorder = harness.app.get(RecordAuditEventUseCase);
      const execute = recorder.execute.bind(recorder);
      recorder.execute = () => Promise.reject(new Error('the trail is down'));
      try {
        const response = await put(RUNTIME, { value: '7' }, '0');

        expect(response.status).toBe(503);
        expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
        expect(response.headers['retry-after']).toBe('5');
      } finally {
        recorder.execute = execute;
      }
      expect(await storedRows()).toBe(0);
      expect(config().workflow.ceilings.maxRunsPerHour).toBe(60);
    });
  });

  describe('restoring the environment', () => {
    it('a `runtime` value restored is the environment again, at once — S-47, S-78', async () => {
      const stored = await change('RC_SESSION_MAX_TURNS', '25');
      expect(config().session.limits.maxTurns).toBe(25);

      const response = await reset('RC_SESSION_MAX_TURNS', stored.revision);

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        storedValue: null,
        effectiveValue: '100',
        source: 'environment',
        revision: '0',
        updatedBy: null,
      });
      expect(config().session.limits.maxTurns).toBe(100);
      expect((await trail('installationSetting.reset')).map((fact) => fact.details)).toEqual([
        { key: 'RC_SESSION_MAX_TURNS', apply: 'runtime', from: '25', to: null },
      ]);
    });

    it('a `restart` value restored before any boot used it waits for nothing — S-48', async () => {
      const stored = await change(RESTART, '6000');

      const response = await reset(RESTART, stored.revision).expect(200);

      expect(response.body).toMatchObject({
        storedValue: null,
        effectiveValue: '5000',
        pending: false,
      });
      expect((await list()).pendingRestart).toBe(0);
    });

    it('a variable with nothing stored answers the same, and the trail gets nothing — S-49, S-50', async () => {
      const first = await reset(RUNTIME, '0');
      const second = await reset(RUNTIME, '0');

      expect(first.status).toBe(200);
      expect(second.body).toEqual(first.body);
      expect(first.body).toMatchObject({ source: 'default', revision: '0' });
      expect(await trail('installationSetting.reset')).toEqual([]);
    });

    it('a restore naming no revision is 428 — S-52', async () => {
      await change(RUNTIME, '7');

      const response = await reset(RUNTIME, null);

      expect(response.status).toBe(428);
      expect(response.body.error.code).toBe('PRECONDITION_REQUIRED');
      expect(await storedRows()).toBe(1);
    });

    it('a variable no catalogue has is 404 — S-53', async () => {
      const response = await reset('RC_NO_SUCH_THING', '0');

      expect(response.status).toBe(404);
      expect(response.body.error.code).toBe('INSTALLATION_SETTING_NOT_FOUND');
    });

    it('the trail down is 503, and the row stays — S-54', async () => {
      const stored = await change(RUNTIME, '7');
      const recorder = harness.app.get(RecordAuditEventUseCase);
      const execute = recorder.execute.bind(recorder);
      recorder.execute = () => Promise.reject(new Error('the trail is down'));
      try {
        const response = await reset(RUNTIME, stored.revision);

        expect(response.status).toBe(503);
        expect(response.body.error.code).toBe('SERVICE_UNAVAILABLE');
      } finally {
        recorder.execute = execute;
      }
      expect(await storedRows()).toBe(1);
      expect(config().workflow.ceilings.maxRunsPerHour).toBe(7);
    });
  });

  describe('at the same time', () => {
    it('two writes at the same revision: one wins, the other is 412 with the revision in force — S-57', async () => {
      const responses = await Promise.all([
        put(RUNTIME, { value: '7' }, '0'),
        put(RUNTIME, { value: '8' }, '0'),
      ]);

      const won = responses.filter((response) => response.status === 200);
      const lost = responses.filter((response) => response.status === 412);
      expect(won).toHaveLength(1);
      expect(lost).toHaveLength(1);
      expect(lost[0]?.body.error).toMatchObject({
        code: 'INSTALLATION_SETTING_CHANGED',
        params: { key: RUNTIME, revision: won[0]?.body.revision },
      });
      expect((await setting(RUNTIME)).storedValue).toBe(won[0]?.body.storedValue);
      // The write that lost never says it happened.
      expect(await trail('installationSetting.changed')).toHaveLength(1);
    });

    it('a write and a restore at the same revision: one wins, the other is 412 — S-58', async () => {
      const stored = await change(RUNTIME, '7');

      const responses = await Promise.all([
        put(RUNTIME, { value: '8' }, stored.revision),
        reset(RUNTIME, stored.revision),
      ]);

      expect(responses.map((response) => response.status).sort()).toEqual([200, 412]);
      expect(responses.find((response) => response.status === 412)?.body.error.code).toBe(
        'INSTALLATION_SETTING_CHANGED',
      );
    });

    it('writes of different variables at once all pass, and both are in force — S-59', async () => {
      const responses = await Promise.all([
        put(RUNTIME, { value: '7' }, '0'),
        put('RC_SESSION_MAX_TURNS', { value: '25' }, '0'),
      ]);

      expect(responses.map((response) => response.status)).toEqual([200, 200]);
      expect(config().workflow.ceilings.maxRunsPerHour).toBe(7);
      expect(config().session.limits.maxTurns).toBe(25);
    });

    it('two values only wrong together never both get in — S-60', async () => {
      const responses = await Promise.all([
        put('RC_PERMISSION_RULE_MAX_LIFETIME_MS', { value: '4000000' }, '0'),
        put('RC_PERMISSION_RULE_DEFAULT_LIFETIME_MS', { value: '5000000' }, '0'),
      ]);

      expect(responses.map((response) => response.status)).toEqual([200, 422]);
      expect(responses[1]?.body.error).toMatchObject({
        code: 'INSTALLATION_SETTING_INVALID',
        params: { rule: 'relation', related: 'RC_PERMISSION_RULE_MAX_LIFETIME_MS' },
      });
      expect(config().permission.ruleMaxLifetimeMs).toBe(4000000);
      expect(config().permission.ruleDefaultLifetimeMs).toBe(3600000);
    });
  });

  describe('in force at once', () => {
    const workflowWith = (timeout: string) =>
      `format: remote-claude/workflow@1\nname: Prazo\ntrigger: { on: manual }\nlimits:\n  timeout: ${timeout}\nsteps:\n  tell:\n    action: notify\n    message: "ok"\n`;
    const checkOf = async (yaml: string) => {
      const response = await http().post('/workflows').set(as(operator)).send({ yaml }).expect(201);
      await db().execute(sql`TRUNCATE TABLE "workflows", "workflow_settings" CASCADE`);
      return response.body.latest.check as { valid: boolean; errors: { messageKey: string }[] };
    };

    it('a ceiling of time put on the screen refuses the next workflow above it — S-63', async () => {
      expect((await checkOf(workflowWith('2h'))).valid).toBe(true);

      await change('RC_WORKFLOW_MAX_TIMEOUT', '1h');

      const check = await checkOf(workflowWith('2h'));
      expect(check.valid).toBe(false);
      expect(check.errors.map((error) => error.messageKey)).toContain(
        'workflow.error.aboveCeiling',
      );
      expect((await checkOf(workflowWith('30m'))).valid).toBe(true);
    });

    it('the cost ceiling is the one the next run is admitted with — S-62', async () => {
      await change('RC_WORKFLOW_MAX_COST_USD', '3');

      expect(config().workflow.ceilings.maxCostUsd).toBe(3);
    });

    it('the capacity of sessions follows the screen; none open is closed — S-67', async () => {
      const registry = harness.app.get(SessionRegistry);
      const before = registry.capacity;

      await change('RC_SESSION_MAX_CONCURRENT', '2');

      expect(before).toBe(10);
      expect(registry.capacity).toBe(2);
      registry.reserve();
      registry.reserve();
      expect(() => registry.reserve()).toThrow(
        expect.objectContaining({ code: 'SESSION_LIMIT_REACHED' }),
      );
      registry.release();
      registry.release();
    });

    it('LOG_LEVEL stored is the level of the backend and the configured one — S-75', async () => {
      await change('LOG_LEVEL', 'debug');

      const level = await http().get('/diagnostics/log-level').set(as(operator)).expect(200);
      expect(level.body).toMatchObject({ current: 'debug', configured: 'debug' });

      const restored = await setting('LOG_LEVEL');
      await reset('LOG_LEVEL', restored.revision).expect(200);
      const back = await http().get('/diagnostics/log-level').set(as(operator)).expect(200);
      expect(back.body).toMatchObject({ current: 'info', configured: 'info' });
    });
  });
});
