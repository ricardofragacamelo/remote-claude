import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

import type { InstallationSetting, InstallationSettingsPayload } from '@remote-claude/contracts';

import { APP_CONFIG } from '@infra/config/environment';
import type { AppConfig } from '@infra/config/environment';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

const SETTINGS_ENVIRONMENT = { RC_OPERATOR_SUBS: SUBJECT };

/** A `restart` variable the suite environment sets to 5000. */
const RESTART = 'RC_FILES_TREE_MAX_ENTRIES';

/**
 * A `restart` value across a boot (ADR-033): stored by one backend, in force in the next — and the
 * rows the next boot refuses set aside, never stopping it.
 */
describe('the configuration of the installation across a restart', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let connection: DatabaseConnection;
  let first: TestApp | null = null;
  let second: TestApp;
  let operator: string;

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
  const plant = (key: string, value: string) =>
    connection.pool.query(
      `INSERT INTO "installation_settings" ("key", "value", "revision", "updated_by")
       VALUES ($1, $2, 'planted', 'auth|somebody-else')`,
      [key, value],
    );

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    connection = openDatabase(database.url);
    operator = await identity.accessToken({ subject: SUBJECT });

    first = await startTestApp(
      database.url,
      identity,
      (builder) => builder,
      undefined,
      SETTINGS_ENVIRONMENT,
    );
    const before = await setting(first, RESTART);
    const stored = await request(first.app.getHttpServer())
      .put(`/installation-settings/${RESTART}`)
      .set(as(operator))
      .set('If-Match', before.revision)
      .send({ value: '6000' })
      .expect(200);
    expect(stored.body).toMatchObject({ pending: true, effectiveValue: '5000' });
    await first.close();
    first = null;

    // Rows the next boot must set aside: a value its validator refuses (S-12), a variable the
    // environment alone sets (S-13), and one no catalogue knows any more (S-14).
    await plant('RC_SESSION_MAX_CONCURRENT', 'many');
    await plant('RC_PUBLIC_URL', 'https://stored.example');
    await plant('RC_GONE_AWAY', 'x');

    second = await startTestApp(
      database.url,
      identity,
      (builder) => builder,
      undefined,
      SETTINGS_ENVIRONMENT,
    );
  });

  afterAll(async () => {
    await first?.close();
    await second.close();
    await connection.pool.end();
    await identity.stop();
    await database.stop();
  });

  it('the stored `restart` value is in force after the restart, and waits no more — S-79, S-10', async () => {
    const after = await setting(second, RESTART);

    expect(after).toMatchObject({
      storedValue: '6000',
      effectiveValue: '6000',
      environmentValue: '5000',
      source: 'database',
      pending: false,
    });
    expect(second.app.get<AppConfig>(APP_CONFIG).files.treeEntries).toBe(6000);
  });

  it('a row the validator refuses is set aside with a warning, and the boot goes on — S-12', async () => {
    const refused = await setting(second, 'RC_SESSION_MAX_CONCURRENT');

    expect(refused).toMatchObject({
      storedValue: 'many',
      effectiveValue: '10',
      source: 'environment',
      rejectedAtBoot: 'invalid',
    });
    expect(second.app.get<AppConfig>(APP_CONFIG).session.capacity.ceiling).toBe(10);
    expect(
      second.log
        .withOp('installationSettings.rejected')
        .filter((line) => line['key'] === 'RC_SESSION_MAX_CONCURRENT'),
    ).toEqual([expect.objectContaining({ level: 'warn', reason: 'invalid' })]);
  });

  it('a row of a variable the environment alone sets is ignored and shown refused — S-13', async () => {
    const refused = await setting(second, 'RC_PUBLIC_URL');

    expect(refused).toMatchObject({
      storedValue: 'https://stored.example',
      rejectedAtBoot: 'fileOnly',
    });
    expect(refused.effectiveValue).not.toBe('https://stored.example');
    expect(
      second.log
        .withOp('installationSettings.rejected')
        .filter((line) => line['key'] === 'RC_PUBLIC_URL'),
    ).toEqual([expect.objectContaining({ level: 'warn', reason: 'fileOnly' })]);
  });

  it('a row of a variable no catalogue knows is ignored with a warning, and listed nowhere — S-14', async () => {
    const view = await list(second);

    expect(view.settings.some((each) => each.key === 'RC_GONE_AWAY')).toBe(false);
    expect(second.log.withOp('installationSettings.unknown')).toEqual([
      expect.objectContaining({ level: 'warn', keys: ['RC_GONE_AWAY'] }),
    ]);
  });

  it('the boot says how many values came from where, never a value — S-137', async () => {
    const [boot] = second.log.withOp('installationSettings.boot');

    expect(boot).toMatchObject({ commandLine: 0, stored: 1, tableIgnored: false });
    const said = JSON.stringify(
      second.log.lines.filter((line) => String(line['op']).startsWith('installationSettings.')),
    );
    expect(said).not.toContain('6000');
    expect(said).not.toContain('many');
    expect(said).not.toContain('stored.example');
  });

  it('restoring a refused row removes it and its refusal — S-56', async () => {
    const refused = await setting(second, 'RC_SESSION_MAX_CONCURRENT');

    const response = await request(second.app.getHttpServer())
      .delete('/installation-settings/RC_SESSION_MAX_CONCURRENT')
      .set(as(operator))
      .set('If-Match', refused.revision)
      .expect(200);

    expect(response.body).toMatchObject({ storedValue: null, rejectedAtBoot: null, revision: '0' });
    expect((await setting(second, 'RC_SESSION_MAX_CONCURRENT')).rejectedAtBoot).toBeNull();
  });

  it('a `restart` value restored after the boot that used it waits for the next one — S-48', async () => {
    const stored = await setting(second, RESTART);

    const response = await request(second.app.getHttpServer())
      .delete(`/installation-settings/${RESTART}`)
      .set(as(operator))
      .set('If-Match', stored.revision)
      .expect(200);

    expect(response.body).toMatchObject({
      storedValue: null,
      effectiveValue: '6000',
      source: 'environment',
      pending: true,
    });
    expect((await list(second)).pendingRestart).toBe(1);
    expect(second.app.get<AppConfig>(APP_CONFIG).files.treeEntries).toBe(6000);
  });
});
