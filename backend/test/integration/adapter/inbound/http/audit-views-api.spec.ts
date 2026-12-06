import { AUDIT_VIEW_LIMIT } from '@application/audit';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

/** The saved views of the trail over HTTP — plan 14, B-23. */
describe('the saved views of the trail over HTTP', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let mine: string;
  let theirs: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    mine = await identity.accessToken({ subject: SUBJECT });
    theirs = await identity.accessToken({ subject: 'auth|other' });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    await harness.app
      .get<PersistenceContext>(PERSISTENCE_CONTEXT)
      .db.execute(sql`TRUNCATE TABLE "audit_saved_views"`);
  });

  const http = () => request(harness.app.getHttpServer());
  const save = (body: object, token = mine) =>
    http().post('/audit/views').set('authorization', `Bearer ${token}`).send(body);

  it('saves, lists, renames and deletes a view — S-99, S-105', async () => {
    const created = await save({
      name: 'shell this week',
      filters: { kind: 'shell', preset: '7d' },
    });
    expect(created.status).toBe(201);
    expect(created.body).toMatchObject({
      name: 'shell this week',
      filters: { kind: 'shell', preset: '7d' },
    });

    const list = await http().get('/audit/views').set('authorization', `Bearer ${mine}`);
    expect(list.body).toMatchObject({ views: [{ id: created.body.id }], limit: 50 });

    const renamed = await http()
      .patch(`/audit/views/${String(created.body.id)}`)
      .set('authorization', `Bearer ${mine}`)
      .send({ name: 'shell' });
    expect(renamed.status).toBe(200);
    expect(renamed.body.name).toBe('shell');

    const removed = await http()
      .delete(`/audit/views/${String(created.body.id)}`)
      .set('authorization', `Bearer ${mine}`);
    expect(removed.status).toBe(204);
  });

  it('a name taken is 409, somebody else`s view 403, a view gone 404 — S-100…S-102', async () => {
    const created = await save({ name: 'a', filters: {} });
    expect((await save({ name: 'a', filters: {} })).body.error.code).toBe('AUDIT_VIEW_NAME_TAKEN');

    const foreign = await http()
      .patch(`/audit/views/${String(created.body.id)}`)
      .set('authorization', `Bearer ${theirs}`)
      .send({ name: 'mine now' });
    expect(foreign.status).toBe(403);

    const gone = await http().delete('/audit/views/nope').set('authorization', `Bearer ${mine}`);
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe('AUDIT_VIEW_NOT_FOUND');
  });

  it('the same request key twice is one view — S-103', async () => {
    const first = await save({ name: 'once', filters: {}, requestKey: 'key-12345678' });
    const again = await save({ name: 'once', filters: {}, requestKey: 'key-12345678' });

    expect(again.body.id).toBe(first.body.id);
    expect(
      (await http().get('/audit/views').set('authorization', `Bearer ${mine}`)).body.views,
    ).toHaveLength(1);
  });

  it('refuses a blank name, filters past their size and nothing to change — 400', async () => {
    expect((await save({ name: '   ', filters: {} })).status).toBe(400);
    expect((await save({ name: 'big', filters: { q: 'x'.repeat(5_000) } })).status).toBe(400);
    const created = await save({ name: 'z', filters: {} });
    const empty = await http()
      .patch(`/audit/views/${String(created.body.id)}`)
      .set('authorization', `Bearer ${mine}`)
      .send({});
    expect(empty.status).toBe(400);
  });

  it('past the ceiling of views per person is 422, saying the ceiling — S-104', async () => {
    for (let index = 0; index < AUDIT_VIEW_LIMIT; index += 1) {
      expect((await save({ name: `view ${String(index)}`, filters: {} })).status).toBe(201);
    }

    const over = await save({ name: 'one more', filters: {} });

    expect(over.status).toBe(422);
    expect(over.body.error).toMatchObject({
      code: 'AUDIT_VIEW_LIMIT_REACHED',
      params: { limit: AUDIT_VIEW_LIMIT },
    });
  });

  it('answers 401 to nobody in particular', async () => {
    expect((await http().get('/audit/views')).status).toBe(401);
  });
});
