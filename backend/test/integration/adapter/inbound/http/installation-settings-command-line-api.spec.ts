import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

import type { InstallationSetting, InstallationSettingsPayload } from '@remote-claude/contracts';

import { APP_CONFIG } from '@infra/config/environment';
import type { AppConfig } from '@infra/config/environment';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

const SETTINGS_ENVIRONMENT = { RC_OPERATOR_SUBS: SUBJECT };

/** A `runtime` variable with nothing else depending on it; its code default is 60. */
const RUNTIME = 'RC_WORKFLOW_MAX_RUNS_PER_HOUR';

/**
 * The backend's command line (ADR-033): `--set KEY=VALUE` over everything, `--env-only` leaving the
 * table out — read at boot from `process.argv`, as `main.ts` passes it.
 */
describe('the configuration of the installation from the command line', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let connection: DatabaseConnection;
  let operator: string;
  const argv = process.argv;

  /** Boots the application as if started with `extra` on its command line. */
  const startWith = async (extra: readonly string[]): Promise<TestApp> => {
    process.argv = [...argv, ...extra];
    try {
      return await startTestApp(
        database.url,
        identity,
        (builder) => builder,
        undefined,
        SETTINGS_ENVIRONMENT,
      );
    } finally {
      process.argv = argv;
    }
  };

  const as = (token: string) => ({ authorization: `Bearer ${token}` });
  const list = async (app: TestApp): Promise<InstallationSettingsPayload> =>
    (
      await request(app.app.getHttpServer())
        .get('/installation-settings')
        .set(as(operator))
        .expect(200)
    ).body as InstallationSettingsPayload;
  const setting = async (app: TestApp, key: string): Promise<InstallationSetting> => {
    const found = (await list(app)).settings.find((each) => each.key === key);
    if (found === undefined) {
      throw new Error(`${key} is not on the list`);
    }
    return found;
  };
  const put = async (app: TestApp, key: string, value: string) =>
    request(app.app.getHttpServer())
      .put(`/installation-settings/${key}`)
      .set(as(operator))
      .set('If-Match', (await setting(app, key)).revision)
      .send({ value });
  const plant = (key: string, value: string) =>
    connection.pool.query(
      `INSERT INTO "installation_settings" ("key", "value", "revision", "updated_by")
       VALUES ($1, $2, 'planted', 'auth|somebody-else')
       ON CONFLICT ("key") DO UPDATE SET "value" = EXCLUDED."value"`,
      [key, value],
    );

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    operator = await identity.accessToken({ subject: SUBJECT });
  });

  afterAll(async () => {
    process.argv = argv;
    await connection.pool.end();
    await identity.stop();
    await database.stop();
  });

  describe('--env-only', () => {
    let harness: TestApp;

    beforeAll(async () => {
      await plant('RC_SESSION_MAX_TURNS', '25');
      await plant('RC_FILES_TREE_MAX_ENTRIES', '6000');
      harness = await startWith(['--env-only']);
    });

    afterAll(async () => {
      await harness.close();
      await connection.pool.query('TRUNCATE "installation_settings"');
    });

    it('leaves every row out: the environment is in force, and the list says so — S-80', async () => {
      const view = await list(harness);
      const turns = view.settings.find((each) => each.key === 'RC_SESSION_MAX_TURNS');
      const tree = view.settings.find((each) => each.key === 'RC_FILES_TREE_MAX_ENTRIES');

      expect(view.tableIgnored).toBe(true);
      expect(view.pendingRestart).toBe(0);
      expect(turns).toMatchObject({
        storedValue: '25',
        effectiveValue: '100',
        source: 'environment',
        shadowedBy: 'envOnly',
        pending: false,
      });
      expect(tree).toMatchObject({
        storedValue: '6000',
        effectiveValue: '5000',
        shadowedBy: 'envOnly',
        pending: false,
      });
      const config = harness.app.get<AppConfig>(APP_CONFIG);
      expect(config.session.limits.maxTurns).toBe(100);
      expect(config.files.treeEntries).toBe(5000);
    });

    it('a write is stored and never applied, not even a `runtime` one — S-81', async () => {
      const response = await put(harness, RUNTIME, '7');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        storedValue: '7',
        effectiveValue: null,
        source: 'default',
        shadowedBy: 'envOnly',
      });
      expect(harness.app.get<AppConfig>(APP_CONFIG).workflow.ceilings.maxRunsPerHour).toBe(60);
    });

    it('the boot says the table was ignored — S-137', () => {
      expect(harness.log.withOp('installationSettings.boot')).toEqual([
        expect.objectContaining({ tableIgnored: true, stored: 0, commandLine: 0 }),
      ]);
    });
  });

  describe('--set', () => {
    let harness: TestApp;

    beforeAll(async () => {
      await plant('RC_SESSION_MAX_TURNS', '25');
      harness = await startWith([
        '--set',
        `${RUNTIME}=7`,
        '--set=RC_SESSION_MAX_TURNS=30',
        '--set',
        'RC_PUBLIC_URL=https://from-the-command.line',
      ]);
    });

    afterAll(async () => {
      await harness.close();
      await connection.pool.query('TRUNCATE "installation_settings"');
    });

    it('wins over the environment and the default — S-125', async () => {
      expect(await setting(harness, RUNTIME)).toMatchObject({
        commandLineValue: '7',
        effectiveValue: '7',
        source: 'commandLine',
        shadowedBy: null,
      });
      expect(harness.app.get<AppConfig>(APP_CONFIG).workflow.ceilings.maxRunsPerHour).toBe(7);
    });

    it('wins over a stored row, which shows it shadowed — S-125', async () => {
      expect(await setting(harness, 'RC_SESSION_MAX_TURNS')).toMatchObject({
        commandLineValue: '30',
        storedValue: '25',
        effectiveValue: '30',
        source: 'commandLine',
        shadowedBy: 'commandLine',
      });
      expect(harness.app.get<AppConfig>(APP_CONFIG).session.limits.maxTurns).toBe(30);
    });

    it('sets a variable the environment alone sets, too — S-131', async () => {
      expect(await setting(harness, 'RC_PUBLIC_URL')).toMatchObject({
        apply: 'file',
        effectiveValue: 'https://from-the-command.line',
        source: 'commandLine',
      });
    });

    it('a value stored on the screen is kept, and changes nothing in force — S-132', async () => {
      const response = await put(harness, RUNTIME, '9');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        storedValue: '9',
        effectiveValue: '7',
        source: 'commandLine',
        shadowedBy: 'commandLine',
      });
      expect(harness.app.get<AppConfig>(APP_CONFIG).workflow.ceilings.maxRunsPerHour).toBe(7);
    });

    it('the boot says how many came from the command line, never their values — S-137', () => {
      const lines = harness.log.withOp('installationSettings.boot');

      expect(lines).toEqual([expect.objectContaining({ commandLine: 3, tableIgnored: false })]);
      expect(JSON.stringify(lines)).not.toContain('from-the-command.line');
    });
  });

  describe('a --set the boot cannot take', () => {
    it.each([
      [['--set', 'RC_NO_SUCH_THING=1'], /RC_NO_SUCH_THING/],
      [['--set', 'RC_SESSION_MAX_CONCURRENT=0'], /RC_SESSION_MAX_CONCURRENT/],
      [['--set', 'RC_SESSION_MAX_TURNS'], /expected KEY=VALUE/],
    ])('%j stops the boot — S-128, S-129, S-130', async (extra, problem) => {
      await expect(startWith(extra)).rejects.toThrow(problem);
    });
  });
});
