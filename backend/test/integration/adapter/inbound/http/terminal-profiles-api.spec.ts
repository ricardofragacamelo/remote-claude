import { chmodSync, copyFileSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir, userInfo } from 'node:os';
import path from 'node:path';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

/** Has profiles of their own, never seen by the subject. */
const OTHER = 'auth|other';

/**
 * `GET` and `PUT /terminals/profiles` against the real machine and a real database — plan 12, B-14:
 * the detected profiles (S-111), the validation that refuses a path (S-113), and a save repeated
 * (S-116).
 */
describe('GET and PUT /terminals/profiles — plan 12, B-14', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let shells: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(
      database.url,
      identity,
      undefined,
      writeTestAllowlist([SUBJECT, OTHER], [], [SUBJECT, OTHER]),
    );
    shells = mkdtempSync(path.join(tmpdir(), 'rc-profiles-api-'));
    copyFileSync('/bin/sh', path.join(shells, 'custom-sh'));
    writeFileSync(path.join(shells, 'plain'), 'not a program');
    chmodSync(path.join(shells, 'plain'), 0o644);
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  async function as(subject: string): Promise<string> {
    return `Bearer ${await identity.accessToken({ subject })}`;
  }

  it('answers 401 without a token', async () => {
    await request(harness.app.getHttpServer()).get('/terminals/profiles').expect(401);
    await request(harness.app.getHttpServer()).put('/terminals/profiles').send({}).expect(401);
  });

  it('lists the account shell first, then the executable ones of /etc/shells, each once — S-111', async () => {
    const response = await request(harness.app.getHttpServer())
      .get('/terminals/profiles')
      .set('authorization', await as(SUBJECT))
      .expect(200);

    const profiles = response.body.profiles as { name: string; path: string; source: string }[];
    expect(profiles[0]).toMatchObject({
      path: userInfo().shell ?? '/bin/sh',
      source: 'account',
      args: ['-l'],
    });
    expect(profiles.slice(1).every((profile) => profile.source === 'detected')).toBe(true);
    expect(new Set(profiles.map((profile) => profile.name)).size).toBe(profiles.length);
    expect(response.body).toMatchObject({ defaultProfile: null, shellIntegration: true });
  });

  it('refuses a relative, a missing and a non-executable path, field by field — S-113', async () => {
    const response = await request(harness.app.getHttpServer())
      .put('/terminals/profiles')
      .set('authorization', await as(SUBJECT))
      .send({
        custom: [
          { name: 'relative', path: 'bin/sh', args: [] },
          { name: 'missing', path: path.join(shells, 'gone'), args: [] },
          { name: 'plain', path: path.join(shells, 'plain'), args: [] },
        ],
        defaultProfile: null,
        shellIntegration: true,
      })
      .expect(400);

    expect(response.body.error).toMatchObject({
      code: 'INVALID_INPUT',
      messageKey: 'terminal.error.profileInvalid',
      details: [
        { field: 'custom[0].path', rule: 'notAbsolute' },
        { field: 'custom[1].path', rule: 'missing' },
        { field: 'custom[2].path', rule: 'notExecutable' },
      ],
    });
  });

  it('saves a list, answers it, and the same save twice leaves the same state — S-116', async () => {
    const body = {
      custom: [{ name: 'custom-sh', path: path.join(shells, 'custom-sh'), args: ['-i'] }],
      defaultProfile: 'custom-sh',
      shellIntegration: false,
    };
    const http = request(harness.app.getHttpServer());
    const auth = await as(SUBJECT);

    const first = await http
      .put('/terminals/profiles')
      .set('authorization', auth)
      .send(body)
      .expect(200);
    const second = await http
      .put('/terminals/profiles')
      .set('authorization', auth)
      .send(body)
      .expect(200);
    const read = await http.get('/terminals/profiles').set('authorization', auth).expect(200);

    expect(second.body).toEqual(first.body);
    expect(read.body).toEqual(first.body);
    expect(read.body).toMatchObject({ defaultProfile: 'custom-sh', shellIntegration: false });
    expect(read.body.profiles.at(-1)).toEqual({ ...body.custom[0], source: 'custom' });
  });

  it("never shows one user's profiles to another", async () => {
    const response = await request(harness.app.getHttpServer())
      .get('/terminals/profiles')
      .set('authorization', await as(OTHER))
      .expect(200);

    expect(
      response.body.profiles.some((profile: { source: string }) => profile.source === 'custom'),
    ).toBe(false);
  });
});
