import { mkdirSync } from 'node:fs';
import type http from 'node:http';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { sql } from 'drizzle-orm';

import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { clearUsage } from '../../../../support/usage-integration-db';
import { recordSpend, refusingTrail } from '../../../../support/usage/usage-budget-support';

/** Somebody else, signed in, whose budgets the suite's subject must never touch. */
const OTHER = 'auth|other';

type Method = 'get' | 'post' | 'patch' | 'delete';

/** Every route of the budgets and their alerts, each with the method it answers. */
const ROUTES: readonly (readonly [Method, string])[] = [
  ['get', '/usage/budgets'],
  ['get', '/usage/budgets/status'],
  ['post', '/usage/budgets'],
  ['patch', '/usage/budgets/b1'],
  ['delete', '/usage/budgets/b1'],
  ['get', '/usage/alerts'],
  ['post', '/usage/alerts/a1/seen'],
];

/** A blocking-free daily budget of the whole account: $10, warning at 50, 80 and 100 %. */
const DAILY = { scope: 'user', period: 'day', limit: '10' } as const;

/** One row of `audit_events`, as a test reads it. */
type TrailRow = {
  readonly kind: string;
  readonly user_id: string;
  readonly details: Record<string, unknown> | null;
};

/**
 * `/usage/budgets*` and `/usage/alerts*` through the real application — the guard, the pipes, the
 * filter, the trail and a real PostgreSQL (plan 16, B-24, B-25, B-27).
 */
describe('the routes of the budgets — plan 16, F3', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let root: string;
  let token: string;
  let otherToken: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    const allowlist = writeTestAllowlist([SUBJECT, OTHER]);
    root = allowlist.root;
    mkdirSync(path.join(root, 'project'));
    harness = await startTestApp(database.url, identity, (builder) => builder, allowlist);
    token = await identity.accessToken({ subject: SUBJECT });
    otherToken = await identity.accessToken({ subject: OTHER });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  afterEach(async () => {
    await db().execute(sql`TRUNCATE TABLE usage_budgets CASCADE`);
    await clearUsage(db());
  });

  const server = () => harness.app.getHttpServer() as http.Server;
  const db = (): PersistenceContext['db'] =>
    harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;

  function call(method: Method, route: string, body?: object, bearer: string = token) {
    const sent = request(server())[method](route).set('authorization', `Bearer ${bearer}`);
    return body === undefined ? sent : sent.send(body);
  }

  async function created(body: object = DAILY): Promise<Record<string, unknown>> {
    const response = await call('post', '/usage/budgets', body);
    expect(response.status, JSON.stringify(response.body)).toBe(200);
    return response.body as Record<string, unknown>;
  }

  async function trailOf(subjectId: string): Promise<TrailRow[]> {
    const result = await db().execute<TrailRow>(
      sql`SELECT kind, user_id, details FROM audit_events WHERE subject_id = ${subjectId} ORDER BY seq`,
    );
    return result.rows;
  }

  const spent = (turnId: string, cost: string): Promise<void> =>
    recordSpend(harness.app, turnId, SUBJECT, cost);

  /** The fields the refusal names, each once. */
  const fieldsOf = (body: { error: { details?: { field: string }[] } }): string[] =>
    [...new Set((body.error.details ?? []).map((detail) => detail.field))].sort();

  it('refuses every route without a credential', async () => {
    for (const [method, route] of ROUTES) {
      const response = await request(server())[method](route);
      expect(response.status, `${method} ${route}`).toBe(401);
    }
  });

  describe('creating — B-24', () => {
    it('creates a budget with the defaults and lists it', async () => {
      const budget = await created();

      expect(budget).toMatchObject({
        scope: 'user',
        folder: null,
        period: 'day',
        unit: 'usd',
        limit: '10.00',
        thresholds: [50, 80, 100],
        mode: 'notify',
        push: false,
        deletedAt: null,
      });
      const listed = await call('get', '/usage/budgets');
      expect(listed.body).toEqual({ budgets: [budget] });
      expect((await call('get', '/usage/budgets', undefined, otherToken)).body).toEqual({
        budgets: [],
      });
    });

    it('keeps a token budget in whole tokens', async () => {
      const budget = await created({ ...DAILY, unit: 'tokens', limit: '2500000', mode: 'block' });

      expect(budget).toMatchObject({ unit: 'tokens', limit: '2500000', mode: 'block' });
    });

    it('puts every problem of the body in details[] — S-93', async () => {
      const response = await call('post', '/usage/budgets', {
        scope: 'user',
        period: 'day',
        limit: '0',
        thresholds: [0, 101, 50, 50],
      });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_INPUT');
      expect(fieldsOf(response.body)).toEqual([
        'limit',
        'thresholds',
        'thresholds.0',
        'thresholds.1',
      ]);
    });

    it.each([
      ['above the ceiling', { limit: '100000.01' }],
      ['with three decimals', { limit: '1.234' }],
      ['negative', { limit: '-5' }],
      ['a fraction of a token', { unit: 'tokens', limit: '1.5' }],
      ['above the ceiling of tokens', { unit: 'tokens', limit: '1000000000001' }],
    ])('refuses a limit %s — S-93', async (_case, change) => {
      const response = await call('post', '/usage/budgets', { ...DAILY, ...change });

      expect(response.status).toBe(400);
      expect(fieldsOf(response.body)).toEqual(['limit']);
    });

    it('refuses a folder budget without its folder, and a budget of the user with one — S-93', async () => {
      const folderless = await call('post', '/usage/budgets', { ...DAILY, scope: 'folder' });
      const misplaced = await call('post', '/usage/budgets', { ...DAILY, folder: root });

      expect(fieldsOf(folderless.body)).toEqual(['folder']);
      expect(fieldsOf(misplaced.body)).toEqual(['folder']);
    });

    it('keeps a folder budget under the canonical path of an allowed folder — S-94', async () => {
      const budget = await created({
        ...DAILY,
        scope: 'folder',
        folder: `${root}/project/../project`,
      });

      expect(budget).toMatchObject({ scope: 'folder', folder: path.join(root, 'project') });
    });

    it('refuses a folder outside the allowlist and one that does not exist — S-94', async () => {
      const outside = await call('post', '/usage/budgets', {
        ...DAILY,
        scope: 'folder',
        folder: tmpdir(),
      });
      const missing = await call('post', '/usage/budgets', {
        ...DAILY,
        scope: 'folder',
        folder: path.join(root, 'missing'),
      });

      expect([outside.status, outside.body.error.code]).toEqual([403, 'WORKSPACE_NOT_ALLOWED']);
      expect([missing.status, missing.body.error.code]).toEqual([404, 'WORKSPACE_NOT_FOUND']);
      expect((await call('get', '/usage/budgets')).body.budgets).toEqual([]);
    });

    it('answers the existing budget for the same values, and a conflict for others — S-95', async () => {
      const first = await created();
      const again = await created();
      const conflict = await call('post', '/usage/budgets', { ...DAILY, limit: '11' });

      expect(again).toEqual(first);
      expect([conflict.status, conflict.body.error.code]).toEqual([409, 'USAGE_BUDGET_CONFLICT']);
      expect((await call('get', '/usage/budgets')).body.budgets).toHaveLength(1);
      expect(await trailOf(String(first['id']))).toHaveLength(1);
    });
  });

  describe('changing and deleting — B-24', () => {
    it('changes the limit, the thresholds, the mode and the push, and nothing else', async () => {
      const budget = await created();

      const response = await call('patch', `/usage/budgets/${String(budget['id'])}`, {
        limit: '20.5',
        unit: 'usd',
        thresholds: [90],
        mode: 'block',
        push: true,
      });

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        id: budget['id'],
        scope: 'user',
        period: 'day',
        limit: '20.50',
        thresholds: [90],
        mode: 'block',
        push: true,
        createdAt: budget['createdAt'],
      });
    });

    it('refuses a change with a problem, or with a field that may not change — S-93', async () => {
      const budget = await created();
      const route = `/usage/budgets/${String(budget['id'])}`;

      const zero = await call('patch', route, { unit: 'usd', limit: '0' });
      const alone = await call('patch', route, { limit: '5' });
      const tokens = await call('patch', route, { unit: 'tokens', limit: '0.5' });
      const scope = await call('patch', route, { period: 'month' });

      expect(fieldsOf(zero.body)).toEqual(['limit']);
      // A limit without its unit would be read in another one: refused, never rescaled.
      expect(fieldsOf(alone.body)).toEqual(['unit']);
      expect(fieldsOf(tokens.body)).toEqual(['limit']);
      expect(scope.status).toBe(400);
    });

    it('refuses the budget of somebody else and an unknown one — S-96', async () => {
      const budget = await created();
      const route = `/usage/budgets/${String(budget['id'])}`;

      const edited = await call('patch', route, { push: true }, otherToken);
      const deleted = await call('delete', route, undefined, otherToken);
      const unknown = await call('patch', '/usage/budgets/nobody', { push: true });
      const unknownDelete = await call('delete', '/usage/budgets/nobody');

      expect([edited.status, edited.body.error.code]).toEqual([403, 'FORBIDDEN']);
      expect([deleted.status, deleted.body.error.code]).toEqual([403, 'FORBIDDEN']);
      expect([unknown.status, unknown.body.error.code]).toEqual([404, 'USAGE_BUDGET_NOT_FOUND']);
      expect(unknownDelete.body.error.code).toBe('USAGE_BUDGET_NOT_FOUND');
      expect((await call('get', '/usage/budgets')).body.budgets).toEqual([budget]);
    });

    it('answers the same deleted budget to a second delete, and edits it no more — S-97', async () => {
      const budget = await created();
      const route = `/usage/budgets/${String(budget['id'])}`;

      const first = await call('delete', route);
      const second = await call('delete', route);
      const edit = await call('patch', route, { push: true });

      expect(first.status).toBe(200);
      expect(first.body.deletedAt).not.toBeNull();
      expect(second.body).toEqual(first.body);
      expect(edit.body.error.code).toBe('USAGE_BUDGET_NOT_FOUND');
      expect((await call('get', '/usage/budgets')).body.budgets).toEqual([]);
      expect((await trailOf(String(budget['id']))).map((row) => row.kind)).toEqual([
        'usage.budgetCreated',
        'usage.budgetDeleted',
      ]);
    });

    it('lets the same budget be created again once deleted — the undo of a delete', async () => {
      const budget = await created();
      await call('delete', `/usage/budgets/${String(budget['id'])}`);

      const again = await created();

      expect(again['id']).not.toBe(budget['id']);
      expect(again['deletedAt']).toBeNull();
    });
  });

  describe('the trail — D-13', () => {
    it('writes each change to the trail with the limit before and after — S-98, S-123', async () => {
      const budget = await created();
      const route = `/usage/budgets/${String(budget['id'])}`;
      await call('patch', route, { limit: '15', unit: 'usd' });
      await call('delete', route);

      expect(await trailOf(String(budget['id']))).toEqual([
        {
          kind: 'usage.budgetCreated',
          user_id: SUBJECT,
          details: expect.objectContaining({ limitBefore: null, limit: '10000000000' }),
        },
        {
          kind: 'usage.budgetUpdated',
          user_id: SUBJECT,
          details: expect.objectContaining({ limitBefore: '10000000000', limit: '15000000000' }),
        },
        {
          kind: 'usage.budgetDeleted',
          user_id: SUBJECT,
          details: expect.objectContaining({ scope: 'user', period: 'day', mode: 'notify' }),
        },
      ]);
    });

    it('creates nothing when the trail cannot take the creation — S-98', async () => {
      const response = await refusingTrail(db(), () => call('post', '/usage/budgets', DAILY));

      expect([response.status, response.body.error.code]).toEqual([500, 'INTERNAL_ERROR']);
      expect((await call('get', '/usage/budgets')).body.budgets).toEqual([]);
    });

    it('changes and deletes nothing when the trail cannot take it — S-98', async () => {
      const budget = await created();
      const route = `/usage/budgets/${String(budget['id'])}`;

      const edit = await refusingTrail(db(), () =>
        call('patch', route, { limit: '1', unit: 'usd', mode: 'block' }),
      );
      const deletion = await refusingTrail(db(), () => call('delete', route));

      expect([edit.status, deletion.status]).toEqual([500, 500]);
      expect((await call('get', '/usage/budgets')).body.budgets).toEqual([budget]);
    });
  });

  describe('the standing and the alerts — B-25, B-27', () => {
    it('raises the alert at once when the limit drops below the spend, once — S-100', async () => {
      await spent('s100-1', '6');
      const budget = await created({ ...DAILY, thresholds: [50, 80] });
      const route = `/usage/budgets/${String(budget['id'])}`;

      const atCreation = (await call('get', '/usage/alerts')).body.alerts;
      await call('patch', route, { limit: '7', unit: 'usd' });
      const afterLowering = (await call('get', '/usage/alerts')).body.alerts;
      await call('patch', route, { limit: '7.5', unit: 'usd' });
      await call('patch', route, { push: true });
      const afterMore = (await call('get', '/usage/alerts')).body.alerts;

      expect(atCreation.map((alert: { threshold: number }) => alert.threshold)).toEqual([50]);
      expect(afterLowering.map((alert: { threshold: number }) => alert.threshold)).toEqual([
        80, 50,
      ]);
      expect(afterLowering[0]).toMatchObject({
        budget: { id: budget['id'], limit: '7.00' },
        spent: '6.00',
        limit: '7.00',
        seenAt: null,
      });
      expect(afterMore).toHaveLength(2);
    });

    it('says what was spent today and where each budget stands', async () => {
      await spent('status-1', '1.5');
      const dollars = await created({ ...DAILY, limit: '2', thresholds: [50, 100] });
      const tokens = await created({ ...DAILY, period: 'month', unit: 'tokens', limit: '60' });

      const response = await call('get', '/usage/budgets/status');

      expect(response.status).toBe(200);
      expect(response.body.todayCostUsd).toBe('1.500000');
      expect(response.body.budgets).toEqual([
        expect.objectContaining({ budgetId: dollars['id'], spent: '1.50', percent: 75 }),
        expect.objectContaining({ budgetId: tokens['id'], spent: '30', percent: 50 }),
      ]);
      expect(response.body.budgets[0].state).toBe('near');
      expect(response.body.budgets[1].state).toBe('within');
      expect(Date.parse(response.body.budgets[0].resetsAt)).toBeGreaterThan(Date.now());
    });

    it('marks an alert seen once for every device of its owner, and only theirs — S-109', async () => {
      await spent('s109-1', '6');
      await created({ ...DAILY, thresholds: [50] });
      const [alert] = (await call('get', '/usage/alerts')).body.alerts;
      const route = `/usage/alerts/${String(alert.id)}/seen`;

      const first = await call('post', route, {});
      const fromAnotherDevice = await call('post', route, {});
      const somebodyElse = await call('post', route, {}, otherToken);

      expect(first.status).toBe(200);
      expect(first.body.seenAt).not.toBeNull();
      expect(fromAnotherDevice.body.seenAt).toBe(first.body.seenAt);
      expect([somebodyElse.status, somebodyElse.body.error.code]).toEqual([404, 'NOT_FOUND']);
      expect((await call('get', '/usage/alerts')).body.alerts[0].seenAt).toBe(first.body.seenAt);
      expect((await call('get', '/usage/alerts', undefined, otherToken)).body.alerts).toEqual([]);
    });

    it('lists the alerts since an instant, and refuses one that is not', async () => {
      await spent('since-1', '6');
      await created({ ...DAILY, thresholds: [50] });

      const future = await call(
        'get',
        `/usage/alerts?since=${new Date(Date.now() + 60_000).toISOString()}`,
      );
      const past = await call('get', '/usage/alerts?since=2000-01-01T00:00:00.000Z');
      const nonsense = await call('get', '/usage/alerts?since=yesterday-ish');

      expect(future.body.alerts).toEqual([]);
      expect(past.body.alerts).toHaveLength(1);
      expect([nonsense.status, fieldsOf(nonsense.body)]).toEqual([400, ['since']]);
    });
  });
});
