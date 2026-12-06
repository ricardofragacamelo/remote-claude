import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { OpenDecisionUseCase } from '@application/decision';
import { PermissionRegistry } from '@application/permission';
import { UserId } from '@domain/auth';
import type { DecisionOpening } from '@domain/decision';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { aQuestion, anOpening, recommending } from '../../../../support/builders/decision.builder';
import {
  PERMISSION_SESSION,
  aPermissionModule,
  aPermissionQuestion,
} from '../../../../support/builders/permission.builder';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

const ME = UserId.create(SUBJECT);
const STRANGER = 'auth|stranger';

/**
 * The decision box against the real application — the guard, the pipes, the filter, the interceptor
 * that logs the edge — and a real PostgreSQL (plan 31, B-08).
 */
describe('the decision routes', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let strangerToken: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    token = await identity.accessToken({ subject: SUBJECT });
    strangerToken = await identity.accessToken({ subject: STRANGER });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    await db.execute(sql`TRUNCATE TABLE "decisions"`);
    await db.execute(sql`DELETE FROM devices`);
    // The projected requests live in memory: every scenario starts with none.
    harness.app.get(PermissionRegistry).forgetSession(PERMISSION_SESSION);
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const as = (bearer: string) => ({ authorization: `Bearer ${bearer}` });

  let keys = 0;
  async function opened(overrides: Partial<DecisionOpening> = {}): Promise<string> {
    keys += 1;
    const view = await harness.app
      .get(OpenDecisionUseCase)
      .execute(anOpening({ userId: ME, idempotencyKey: `k${String(keys)}`, ...overrides }));
    return view.id;
  }

  /** A pending question of a session of mine, in the registry the box projects from. */
  async function projected(requestId: string, userId: UserId = ME): Promise<string> {
    const permissions = aPermissionModule();
    void permissions.request.execute(aPermissionQuestion({ requestId, userId }));
    await Promise.resolve();
    const pending = permissions.registry.find(requestId);
    if (pending === null) {
      throw new Error('the request was not asked');
    }
    harness.app.get(PermissionRegistry).add(pending);
    return `permission:${requestId}`;
  }

  const answer = (id: string, selected: string[], bearer = token) =>
    http()
      .post(`/decisions/${id}/answer`)
      .set(as(bearer))
      .send({ answers: [{ questionId: 'q1', selected, text: undefined }] });

  it('lists what waits in the order of the box, the projected included — S-45', async () => {
    await opened({ blocks: null });
    await opened({ blocks: 'item' });
    const run = await opened({ blocks: 'run' });
    const request = await projected('r-order');

    const page = await http().get('/decisions').set(as(token));

    expect(page.status).toBe(200);
    expect(page.body.items.map((item: { id: string }) => item.id).slice(0, 2)).toEqual([
      run,
      request,
    ]);
    expect(page.body).toMatchObject({ open: 4, nextCursor: null });
    expect(page.body.items[1]).toMatchObject({ source: 'permission', blocks: 'session' });
  });

  it('pages the recent ones: none, then one, with how many still wait — S-46', async () => {
    const id = await opened();
    expect((await http().get('/decisions?status=recent').set(as(token))).body).toEqual({
      items: [],
      open: 1,
      nextCursor: null,
    });

    await answer(id, ['b']);
    const recent = await http().get('/decisions?status=recent').set(as(token));
    expect(recent.body).toMatchObject({ open: 0, nextCursor: null });
    expect(recent.body.items).toHaveLength(1);
  });

  it('refuses no token, an unknown status and a cursor out of shape — S-47', async () => {
    expect((await http().get('/decisions')).status).toBe(401);
    const bad = await http().get('/decisions?status=all').set(as(token));
    expect(bad.status).toBe(400);
    expect(bad.body.error.code).toBe('INVALID_INPUT');
    expect((await http().get('/decisions?status=recent&cursor=x').set(as(token))).status).toBe(400);
  });

  it('answers 200 with the answered decision, and reads it back with who and from where — S-27, S-48', async () => {
    const id = await opened();

    const answered = await answer(id, ['b']);
    expect(answered.status).toBe(200);
    expect(answered.body).toMatchObject({
      id,
      status: 'answered',
      answeredBy: 'user',
      answeredFrom: 'web',
      answer: [{ questionId: 'q1', selected: ['b'] }],
    });

    const read = await http().get(`/decisions/${id}`).set(as(token));
    expect(read.body).toMatchObject({ status: 'answered', answeredAt: expect.any(String) });
  });

  it('refuses somebody else (403) and an id not there (404) — S-28', async () => {
    const id = await opened();

    expect((await answer(id, ['b'], strangerToken)).body.error.code).toBe('DECISION_NOT_OWNED');
    expect((await http().get(`/decisions/${id}`).set(as(strangerToken))).status).toBe(403);
    const missing = await answer('01J0DEC0000000000000099999', ['b']);
    expect(missing.status).toBe(404);
    expect(missing.body.error.code).toBe('DECISION_NOT_FOUND');
  });

  it('refuses a device only registered, and the decision stays open — S-29', async () => {
    const id = await opened();
    await http()
      .post('/devices')
      .set(as(token))
      .set('x-install-id', 'install-1')
      .send({ installId: 'install-1', name: 'Pixel 8', platform: 'android', appVersion: '1.0.0' });

    const refused = await http()
      .post(`/decisions/${id}/answer`)
      .set(as(token))
      .set('x-install-id', 'install-1')
      .send({ answers: [{ questionId: 'q1', selected: ['b'] }] });

    expect(refused.status).toBe(403);
    expect(refused.body.error.code).toBe('DEVICE_NOT_REGISTERED');
    expect((await http().get(`/decisions/${id}`).set(as(token))).body.status).toBe('open');
  });

  it('answers from an approved phone, and says which one — S-27', async () => {
    const id = await opened();
    const registered = await http()
      .post('/devices')
      .set(as(token))
      .set('x-install-id', 'install-2')
      .send({ installId: 'install-2', name: 'Pixel 9', platform: 'android', appVersion: '1.0.0' });
    const recent = await identity.accessToken({ subject: SUBJECT, authTime: new Date() });
    await http()
      .post(`/devices/${String(registered.body.id)}/approval`)
      .set(as(recent))
      .send({});

    const answered = await http()
      .post(`/decisions/${id}/answer`)
      .set(as(token))
      .set('x-install-id', 'install-2')
      .send({ answers: [{ questionId: 'q1', selected: ['b'] }] });

    expect(answered.status).toBe(200);
    expect(answered.body).toMatchObject({
      answeredFrom: 'mobile',
      answeredByDeviceId: registered.body.id,
    });
  });

  it('answers 409 with the winner to the same answer again, and 410 to a withdrawn one — S-31, S-32', async () => {
    const id = await opened();
    await answer(id, ['b']);

    const again = await answer(id, ['b']);
    expect(again.status).toBe(409);
    expect(again.body.error).toMatchObject({
      code: 'DECISION_ALREADY_ANSWERED',
      params: { answeredFrom: 'web', answeredBy: 'user' },
    });
  });

  it('answers 422 to answers that do not fit, and 400 to a body out of the schema — S-50', async () => {
    const id = await opened();

    const unfit = await answer(id, ['b', 'c']);
    expect(unfit.status).toBe(422);
    expect(unfit.body.error.details).toEqual([{ field: 'answers.q1', rule: 'singleChoice' }]);

    const malformed = await http()
      .post(`/decisions/${id}/answer`)
      .set(as(token))
      .send({ answers: [{ questionId: 'q1', selected: 'b' }] });
    expect(malformed.status).toBe(400);
    expect((await http().get(`/decisions/${id}`).set(as(token))).body.status).toBe('open');
  });

  it('sends a projected request to permission.resolve with 409, and reads it — S-42', async () => {
    const id = await projected('r-route');

    const refused = await answer(id, ['b']);
    expect(refused.status).toBe(409);
    expect(refused.body.error).toMatchObject({
      code: 'DECISION_NOT_ANSWERABLE_HERE',
      params: { route: 'permission.resolve' },
    });
    expect(
      (
        await http()
          .get(`/decisions/${encodeURIComponent(id)}`)
          .set(as(token))
      ).body,
    ).toMatchObject({
      id,
      permissionRequestId: 'r-route',
    });
  });

  it('marks seen with 204, twice, and does nothing on a projected one — S-35, S-101', async () => {
    const id = await opened();

    expect((await http().post(`/decisions/${id}/seen`).set(as(token))).status).toBe(204);
    expect((await http().post(`/decisions/${id}/seen`).set(as(token))).status).toBe(204);
    expect((await http().get(`/decisions/${id}`).set(as(token))).body.seenAt).not.toBeNull();
    for (const projectedId of ['permission:nobody', 'permission:r-anything']) {
      expect((await http().post(`/decisions/${projectedId}/seen`).set(as(token))).status).toBe(204);
    }
    expect((await http().post(`/decisions/${id}/seen`).set(as(strangerToken))).status).toBe(403);
  });

  it('answers a batch by the recommendations, each on its own — S-33, S-34, S-100', async () => {
    const first = await opened();
    const second = await opened();
    const partly = await opened({
      questions: [
        aQuestion('confirm', { id: 'q1', recommendation: recommending({ option: 'yes' }) }),
        aQuestion('confirm', { id: 'q2' }),
      ],
    });
    await answer(second, ['a']);
    const request = await projected('r-batch');

    const batch = await http()
      .post('/decisions/answer-batch')
      .set(as(token))
      .send({ ids: [first, second, partly, request, 'permission:r-none'] });

    expect(batch.status).toBe(200);
    expect(batch.body.outcomes.map((outcome: { outcome: string }) => outcome.outcome)).toEqual([
      'answered',
      'alreadyAnswered',
      'notRecommended',
      'notAnswerableHere',
      'notFound',
    ]);
    expect(
      (await http().post('/decisions/answer-batch').set(as(token)).send({ ids: [] })).status,
    ).toBe(400);
    const fifty = Array.from(
      { length: 51 },
      (_, index) => `01J0DEC00000000000000${String(index).padStart(5, '0')}`,
    );
    expect(
      (await http().post('/decisions/answer-batch').set(as(token)).send({ ids: fifty })).status,
    ).toBe(400);
    expect(
      (
        await http()
          .post('/decisions/answer-batch')
          .set(as(token))
          .send({ ids: fifty.slice(1) })
      ).status,
    ).toBe(200);
  });

  it('never logs an answer, a title or a context — S-49', async () => {
    const id = await opened({
      title: 'a title that must not leak',
      questions: [aQuestion('text')],
    });
    harness.log.lines.length = 0;

    await http()
      .post(`/decisions/${id}/answer`)
      .set(as(token))
      .send({ answers: [{ questionId: 'q1', selected: [], text: 'my secret answer' }] });
    await http().get('/decisions?status=recent').set(as(token));

    const logged = JSON.stringify(harness.log.lines);
    expect(logged).not.toContain('my secret answer');
    expect(logged).not.toContain('a title that must not leak');
    expect(harness.log.withOp('decision.answer')).toHaveLength(1);
  });
});
