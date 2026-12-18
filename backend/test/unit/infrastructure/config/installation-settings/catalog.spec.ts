import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { FILE_REASONS } from '@domain/installation-settings';
import { environmentSchema } from '@infra/config/environment';
import { processEnvironment } from '@infra/config/process-environment';
import { buildCatalog, settingIdOf } from '@infra/config/installation-settings/catalog';
import { CORE_CATALOG } from '@infra/config/installation-settings/catalog-lines';
import { catalogOf } from '@infra/config/installation-settings/boot';
import { ENGINE_ENVIRONMENTS } from '@infra/modules/engines';

const DECLARATION = /^(#\s?)?([A-Z][A-Z0-9_]*)=/;
const SECTION = /^# --- (.+?) -+\s*$/;

/** Every variable `.env.example` declares, commented or not, in order, with the section it is in. */
function declared(): { readonly key: string; readonly section: string }[] {
  const file = fileURLToPath(new URL('../../../../../../.env.example', import.meta.url));
  const seen = new Set<string>();
  const found: { key: string; section: string }[] = [];
  let section = '';
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    section = SECTION.exec(line)?.[1] ?? section;
    const key = DECLARATION.exec(line)?.[2];
    if (key !== undefined && !seen.has(key)) {
      seen.add(key);
      found.push({ key, section });
    }
  }
  return found;
}

const CATALOG = catalogOf(ENGINE_ENVIRONMENTS);
const byKey = new Map(CATALOG.map((definition) => [definition.key, definition]));

describe('the catalogue of the variables of the environment (ADR-033)', () => {
  it('has an entry for every variable of .env.example, commented or not, and none more — S-01', () => {
    const keys = declared().map((each) => each.key);

    expect(keys.filter((key) => !byKey.has(key))).toEqual([]);
    expect(CATALOG.map((each) => each.key).filter((key) => !keys.includes(key))).toEqual([]);
    expect(new Set(CATALOG.map((each) => each.key)).size).toBe(CATALOG.length);
  });

  it('follows the order of .env.example — S-25', () => {
    expect(CATALOG.map((each) => each.key)).toEqual(declared().map((each) => each.key));
  });

  it('puts the variables of one section of .env.example in one group, and of two sections in two — S-25', () => {
    const groupOf = new Map<string, string>();
    for (const { key, section } of declared()) {
      const group = byKey.get(key)?.group ?? '';
      expect(groupOf.get(section) ?? group, `${key} in "${section}"`).toBe(group);
      groupOf.set(section, group);
    }

    expect(new Set(groupOf.values()).size).toBe(groupOf.size);
  });

  it('only puts on the screen a variable the backend reads — S-02', () => {
    const read = new Set([
      ...Object.keys(processEnvironment()),
      ...ENGINE_ENVIRONMENTS.flatMap((engine) => Object.keys(engine.settings?.shape ?? {})),
    ]);

    const unread = CATALOG.filter((each) => each.apply !== 'file' && !read.has(each.key)).map(
      (each) => each.key,
    );

    expect(unread).toEqual([]);
  });

  it('marks unread only what nothing of the backend reads — S-02', () => {
    const read = new Set(Object.keys(processEnvironment()));

    for (const definition of CATALOG.filter((each) => each.fileReason === 'unread')) {
      expect(read.has(definition.key), definition.key).toBe(false);
    }
  });

  it('gives a reason to every file variable, and only to them — S-03', () => {
    for (const definition of CATALOG) {
      expect(definition.fileReason !== null, definition.key).toBe(definition.apply === 'file');
      if (definition.fileReason !== null) {
        expect(FILE_REASONS).toContain(definition.fileReason);
      }
    }
  });

  it.each(['DATABASE_URL', 'RC_POSTGRES_PASSWORD', 'RC_KEYCLOAK_ADMIN_PASSWORD'])(
    'keeps %s secret, set by the environment alone — S-04',
    (key) => {
      expect(byKey.get(key)).toMatchObject({ secret: true, apply: 'file' });
    },
  );

  it('keeps no other variable secret — S-04', () => {
    expect(
      CATALOG.filter((each) => each.secret)
        .map((each) => each.key)
        .sort(),
    ).toEqual(['DATABASE_URL', 'RC_KEYCLOAK_ADMIN_PASSWORD', 'RC_POSTGRES_PASSWORD']);
  });

  it('leaves who may change the screen to the environment — S-05', () => {
    expect(byKey.get('RC_OPERATOR_SUBS')).toMatchObject({ apply: 'file', fileReason: 'authority' });
  });

  it.each([
    'LOG_LEVEL',
    'RC_WORKFLOW_MAX_COST_USD',
    'RC_WORKFLOW_MAX_TIMEOUT',
    'RC_WORKFLOW_MAX_RUNS_PER_HOUR',
    'RC_SESSION_MAX_CONCURRENT',
    'RC_SESSION_IDLE_TTL_MS',
    'RC_PERMISSION_TIMEOUT_MS',
    'RC_QUESTION_TIMEOUT_MS',
    'RC_PERMISSION_RULE_MAX_LIFETIME_MS',
    'RC_TERMINAL_MAX_PER_USER',
    'RC_WS_MAX_FRAMES_PER_SECOND',
    'RC_WS_MAX_FRAME_BYTES',
    'RC_AUDIT_RETENTION_DAYS',
    'RC_USAGE_RETENTION_DAYS',
  ])('takes %s in force at once — S-06', (key) => {
    expect(byKey.get(key)?.apply).toBe('runtime');
  });

  it('keeps runtime to the limits of workflows, sessions, permissions, terminal, WebSocket and webhooks, the retentions and LOG_LEVEL — S-06', () => {
    // The webhook's ceilings are read at each call (plan 37, D-27).
    const family =
      /^(LOG_LEVEL|RC_(WORKFLOW|SESSION|PERMISSION|QUESTION|TERMINAL|WS|WEBHOOK)_.+|RC_(AUDIT|USAGE)_RETENTION_DAYS)$/;

    expect(CATALOG.filter((each) => each.apply === 'runtime' && !family.test(each.key))).toEqual(
      [],
    );
  });

  it('names every variable in the vocabulary of the catalogues of text', () => {
    expect(settingIdOf('RC_WORKFLOW_MAX_TIMEOUT')).toBe('workflowMaxTimeout');
    expect(settingIdOf('LOG_LEVEL')).toBe('logLevel');
    expect(settingIdOf('OIDC_CLIENT_ID_WEB')).toBe('oidcClientIdWeb');
    expect(settingIdOf('RC_FILES_HISTORY_DIR')).toBe('filesHistoryDir');
    expect(byKey.get('RC_SESSION_MAX_CONCURRENT')?.id).toBe('sessionMaxConcurrent');
  });

  it('marks the variables of an engine with the engine, and the core with none', () => {
    expect(byKey.get('RC_SESSION_DEFAULT_MODEL')?.engine).toBe('claude');
    expect(byKey.get('RC_SESSION_MAX_CONCURRENT')?.engine).toBeNull();
  });

  it('reads the kind and the bounds of each entry from the schema of the boot — S-08', () => {
    expect(byKey.get('RC_SESSION_MAX_CONCURRENT')).toMatchObject({
      kind: 'number',
      min: 1,
      max: 100,
    });
    expect(byKey.get('LOG_LEVEL')).toMatchObject({ kind: 'option' });
    expect(byKey.get('RC_POSTGRES_PORT')).toMatchObject({ kind: 'text' });
    expect(Object.keys(environmentSchema.shape).every((key) => byKey.has(key))).toBe(true);
  });

  describe('building it', () => {
    const line = (key: string, group = 'one') => ({
      key,
      group,
      apply: 'restart' as const,
      fileReason: null,
      secret: false,
    });

    it('puts an engine line after the one it names', () => {
      const definitions = buildCatalog([line('RC_A'), line('RC_B')], {}, [
        {
          engine: 'test',
          settings: {
            lines: [{ ...line('RC_ENGINE_X'), after: 'RC_A' }],
            shape: { RC_ENGINE_X: z.coerce.number().max(4) },
            read: () => ({}),
          },
        },
      ]);

      expect(definitions.map((each) => each.key)).toEqual(['RC_A', 'RC_ENGINE_X', 'RC_B']);
      expect(definitions[1]).toMatchObject({
        engine: 'test',
        kind: 'number',
        max: 4,
        id: 'engineX',
      });
    });

    it('puts last an engine line naming a variable nobody declared, so it is never lost', () => {
      const definitions = buildCatalog([line('RC_A')], {}, [
        {
          engine: 'test',
          settings: {
            lines: [{ ...line('RC_ENGINE_X'), after: 'RC_NOWHERE' }],
            shape: {},
            read: () => ({}),
          },
        },
      ]);

      expect(definitions.map((each) => each.key)).toEqual(['RC_A', 'RC_ENGINE_X']);
    });

    it('takes nothing from an engine that declares no settings', () => {
      expect(
        buildCatalog([line('RC_A')], {}, [{ engine: 'bare' }]).map((each) => each.key),
      ).toEqual(['RC_A']);
    });

    it('describes the core variables by the core schema, and those it lacks as text', () => {
      const [known, unknown] = buildCatalog(
        [line('RC_A'), line('RC_B')],
        { RC_A: z.enum(['x', 'y']) },
        [],
      );

      expect(known).toMatchObject({ kind: 'option', options: ['x', 'y'], engine: null });
      expect(unknown).toMatchObject({ kind: 'text' });
    });
  });

  it('lists the core in the order it was declared', () => {
    expect(CORE_CATALOG[0]?.key).toBe('RC_POSTGRES_PORT');
  });
});

describe('the variables of plan 37, declared before their readers — S-04, D-27', () => {
  const MAIL_AND_WEBHOOKS = [
    'RC_MAIL_SMTP_HOST',
    'RC_MAIL_SMTP_PORT',
    'RC_MAIL_SMTP_SECURITY',
    'RC_MAIL_SMTP_USER',
    'RC_MAIL_SMTP_PASSWORD_FILE',
    'RC_MAIL_FROM',
    'RC_WEBHOOK_TIMEOUT_MS',
    'RC_WEBHOOK_MAX_RESPONSE_BYTES',
  ];

  it('puts the mail and the webhook in a group of their own, in the order of .env.example', () => {
    expect(
      CATALOG.filter((each) => each.group === 'emailAndWebhooks').map((each) => each.key),
    ).toEqual(MAIL_AND_WEBHOOKS);
  });

  it('puts the cadence of the schedule with the other variables of the workflows', () => {
    expect(byKey.get('RC_WORKFLOW_SCHEDULE_TICK_MS')).toMatchObject({
      group: 'workflows',
      id: 'workflowScheduleTickMs',
    });
  });

  const MAIL = MAIL_AND_WEBHOOKS.filter((key) => key.startsWith('RC_MAIL_'));

  it.each(MAIL)('reads %s from F1 on, at the next boot, and never as a secret — D-27', (key) => {
    expect(byKey.get(key)).toMatchObject({ apply: 'restart', fileReason: null, secret: false });
  });

  const WEBHOOK = MAIL_AND_WEBHOOKS.filter((key) => key.startsWith('RC_WEBHOOK_'));

  it.each(WEBHOOK)('reads %s from F2 on, at once, and never as a secret — D-27', (key) => {
    expect(byKey.get(key)).toMatchObject({ apply: 'runtime', fileReason: null, secret: false });
  });

  it('shows the cadence of the schedule as declared and read by nothing yet, and never as a secret', () => {
    expect(byKey.get('RC_WORKFLOW_SCHEDULE_TICK_MS')).toMatchObject({
      apply: 'file',
      fileReason: 'unread',
      secret: false,
    });
  });
});
