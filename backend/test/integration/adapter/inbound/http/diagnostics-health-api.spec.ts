import { readFileSync, renameSync, writeFileSync } from 'node:fs';

import type pg from 'pg';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import { SessionRegistry } from '@application/session';
import { DATABASE_POOL } from '@infra/database/database.tokens';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
import type { ScriptOptions } from '../../../../fakes/agent-sdk/scripted-query';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

/** Signed in, with a root of the allowlist, and no operator. */
const SOMEBODY = 'auth|somebody';

/** Signed in, with no root at all. */
const STRANGER = 'auth|stranger';

interface Item {
  readonly id: string;
  readonly category: string;
  readonly status: string;
  readonly reason?: string;
  readonly messageKey: string;
  readonly fixKey?: string;
  readonly params: Record<string, unknown>;
  readonly details?: Record<string, unknown>;
  readonly engine?: { readonly id: string; readonly displayName: string };
}

/**
 * The health of the installation over HTTP — plan 18, B-24…B-28, against the real application: the
 * guard, the executor, every check of the core reading its owner module, the engine's item from
 * `describe()` and the Claude extension's, with the Agent SDK replaced by the recorded one, a real
 * PostgreSQL and a real allowlist on the disk.
 */
describe('the health of the installation over HTTP — plan 18, F3', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let operator: string;
  let somebody: string;
  let stranger: string;
  let script: ScriptOptions = { fixture: 'text-turn', initialization: { account: {} } };
  let databaseStopped = false;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(
      database.url,
      identity,
      (builder) =>
        builder
          .overrideProvider(QUERY_FACTORY)
          .useValue((params: Parameters<ReturnType<typeof scriptedSdk>['createQuery']>[0]) =>
            scriptedSdk(script).createQuery(params),
          ),
      writeTestAllowlist([SUBJECT, SOMEBODY]),
      { RC_OPERATOR_SUBS: SUBJECT },
    );
    operator = await identity.accessToken({ subject: SUBJECT });
    somebody = await identity.accessToken({ subject: SOMEBODY });
    stranger = await identity.accessToken({ subject: STRANGER });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    if (!databaseStopped) {
      await database.stop();
    }
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const read = (token: string = operator) =>
    http().get('/diagnostics/health').set('authorization', `Bearer ${token}`);
  const run = (checks?: readonly string[], token: string = operator) =>
    http()
      .post('/diagnostics/health/run')
      .set('authorization', `Bearer ${token}`)
      .send(checks === undefined ? {} : { checks });
  const itemOf = (body: { items: readonly Item[] }, id: string): Item | undefined =>
    body.items.find((item) => item.id === id);
  const pool = (): pg.Pool => harness.app.get<pg.Pool>(DATABASE_POOL);

  /**
   * Somebody new for every "check again" that needs no role — each user has six a minute (S-88), and
   * the suite asks more than that of the same installation.
   */
  let minted = 0;
  const anyone = (): Promise<string> => {
    minted += 1;
    return identity.accessToken({ subject: `auth|runner-${String(minted)}` });
  };

  it('refuses the report and "check again" without a credential — S-107', async () => {
    expect((await http().get('/diagnostics/health')).status).toBe(401);
    expect((await http().post('/diagnostics/health/run').send({})).status).toBe(401);
  });

  it('answers 200 with every item, a fail or a warn included, and keeps it 30 s — S-107, S-87', async () => {
    const first = await read().set('x-trace-id', 'trace-health-1');
    const second = await read();

    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ cached: false, traceId: 'trace-health-1' });
    expect(first.body.items.map((item: Item) => item.id)).toEqual(
      expect.arrayContaining([
        'process',
        'database',
        'migrations',
        'allowlist',
        'identity',
        'sessions',
        'gateway',
        'push',
        'logBuffer',
        'logLevel',
        'disk',
        'audit',
        'engine:claude',
        'claude.installation',
        'watchers',
      ]),
    );
    // A push credential nobody configured is a warning, and the reading still worked — S-96.
    expect(itemOf(first.body, 'push')).toMatchObject({
      status: 'warn',
      reason: 'HEALTH_PUSH_UNCONFIGURED',
      messageKey: 'diagnostics.reason.pushUnconfigured',
      fixKey: 'diagnostics.fix.pushUnconfigured',
    });
    expect(['warn', 'fail']).toContain(first.body.status);
    expect(second.body).toMatchObject({ cached: true, checkedAt: first.body.checkedAt });
  });

  it('leaves out the terminals of an installation that opened the terminal to nobody — S-105', async () => {
    const body = (await read()).body;

    expect(itemOf(body, 'terminals')).toBeUndefined();
    expect(itemOf(body, 'watchers')).toMatchObject({
      category: 'resources',
      status: 'ok',
      params: { count: expect.any(Number) },
    });
  });

  it('says the database, the migrations and the identity are well while they are', async () => {
    const body = (await run(['database', 'migrations', 'identity'])).body;

    expect(body.items).toEqual([
      expect.objectContaining({ id: 'database', status: 'ok' }),
      expect.objectContaining({ id: 'migrations', status: 'ok' }),
      expect.objectContaining({ id: 'identity', status: 'ok' }),
    ]);
  });

  it('shows somebody the state and what to do, and only the operator the machine — S-108', async () => {
    const mine = (await read(somebody)).body;
    const theirs = (await read(operator)).body;

    expect(itemOf(mine, 'process')?.details).not.toHaveProperty('pid');
    expect(itemOf(theirs, 'process')?.details).toMatchObject({ pid: process.pid });
    expect(itemOf(mine, 'sessions')?.details).not.toHaveProperty('bySubject');
    expect(itemOf(theirs, 'sessions')?.details).toHaveProperty('bySubject');
    expect(itemOf(mine, 'identity')).not.toHaveProperty('details');
    expect(itemOf(theirs, 'identity')?.details).toMatchObject({ issuer: identity.issuer });
    expect(JSON.stringify(itemOf(mine, 'disk'))).not.toContain('rc-checkpoints');
    expect(JSON.stringify(itemOf(mine, 'claude.installation'))).not.toContain('configDir"');
    expect(itemOf(theirs, 'claude.installation')?.details).toHaveProperty('configDir');
  });

  it('names the migrations the database lacks, and the ones it has that the code does not — S-91, S-92', async () => {
    const [last] = (
      await pool().query<{ name: string }>('SELECT "name" FROM "_migrations" ORDER BY "name" DESC')
    ).rows;
    const name = String(last?.name);

    await pool().query('DELETE FROM "_migrations" WHERE "name" = $1', [name]);
    const pending = itemOf((await run(['migrations'], await anyone())).body, 'migrations');
    await pool().query('INSERT INTO "_migrations" ("name") VALUES ($1)', [name]);
    await pool().query('INSERT INTO "_migrations" ("name") VALUES ($1)', [
      '9999_from_the_future.sql',
    ]);
    const ahead = itemOf((await run(['migrations'], await anyone())).body, 'migrations');
    await pool().query('DELETE FROM "_migrations" WHERE "name" = $1', ['9999_from_the_future.sql']);

    expect(pending).toMatchObject({
      status: 'fail',
      reason: 'HEALTH_MIGRATIONS_PENDING',
      params: { count: 1, names: name },
    });
    expect(ahead).toMatchObject({
      status: 'fail',
      reason: 'HEALTH_MIGRATIONS_AHEAD',
      params: { count: 1, names: '9999_from_the_future.sql' },
    });
  });

  it('fails the allowlist that no longer reads, the problems to the operator only — S-93', async () => {
    const file = harness.allowlist.file;
    const original = readFileSync(file, 'utf8');

    writeFileSync(file, 'roots: [unclosed', 'utf8');
    try {
      const forOperator = itemOf((await run(['allowlist'])).body, 'allowlist');
      const forSomebody = itemOf((await read(somebody)).body, 'allowlist');

      expect(forOperator).toMatchObject({
        status: 'fail',
        reason: 'HEALTH_ALLOWLIST_INVALID',
        details: { problems: [expect.stringContaining('YAML')] },
      });
      expect(forSomebody).toMatchObject({ status: 'fail', reason: 'HEALTH_ALLOWLIST_INVALID' });
      expect(forSomebody).not.toHaveProperty('details');
    } finally {
      writeFileSync(file, original, 'utf8');
    }
  });

  it('warns of a root that vanished, naming it to whoever has it and to the operator — S-94', async () => {
    const root = harness.allowlist.root;

    renameSync(root, `${root}-gone`);
    try {
      const forOperator = itemOf((await run(['allowlist'])).body, 'allowlist');
      const forOwner = itemOf((await read(somebody)).body, 'allowlist');
      const forStranger = itemOf((await read(stranger)).body, 'allowlist');

      expect(forOperator).toMatchObject({
        status: 'warn',
        reason: 'HEALTH_ALLOWLIST_ROOT_MISSING',
        params: { missing: 1, names: root },
      });
      expect(forOwner?.params).toMatchObject({ names: root });
      expect(forStranger).toMatchObject({ status: 'warn', params: { missing: 1 } });
      expect(forStranger?.params).not.toHaveProperty('names');
    } finally {
      renameSync(`${root}-gone`, root);
    }
    expect(itemOf((await run(['allowlist'], await anyone())).body, 'allowlist')?.status).toBe('ok');
  });

  it('warns at the ceiling of sessions, and is ok one below — S-95', async () => {
    const sessions = harness.app.get(SessionRegistry);
    const free = sessions.capacity - sessions.size;

    for (let slot = 0; slot < free - 1; slot += 1) {
      sessions.reserve();
    }
    try {
      const below = itemOf((await run(['sessions'], await anyone())).body, 'sessions');
      sessions.reserve();
      const at = itemOf((await run(['sessions'], await anyone())).body, 'sessions');

      expect(below).toMatchObject({ status: 'ok', params: { live: sessions.capacity - 1 } });
      expect(at).toMatchObject({
        status: 'warn',
        reason: 'HEALTH_SESSIONS_AT_LIMIT',
        params: { live: sessions.capacity, limit: sessions.capacity },
      });
    } finally {
      for (let slot = 0; slot < free; slot += 1) {
        sessions.release();
      }
    }
  });

  it('reads the login from plan 13’s check: unknown until asked, then not signed in with Claude’s fix — S-101, S-135', async () => {
    const before = itemOf((await run(['engine:claude'], await anyone())).body, 'engine:claude');

    expect(before).toMatchObject({
      category: 'engine',
      engine: { id: 'claude', displayName: 'Claude Code' },
      status: 'ok',
      messageKey: 'diagnostics.check.engineLoginUnknown',
      params: { engine: 'claude', agent: 'Claude Code' },
    });

    const account = await http()
      .get('/engines/claude/account?refresh=true')
      .set('authorization', `Bearer ${operator}`);
    expect(account.body).toMatchObject({ state: 'loginRequired' });

    const after = itemOf((await run(['engine:claude'], await anyone())).body, 'engine:claude');
    expect(after).toMatchObject({
      status: 'fail',
      reason: 'HEALTH_AGENT_NOT_AUTHENTICATED',
      messageKey: 'diagnostics.reason.agentNotAuthenticated',
      fixKey: 'engines.claude.health.fixLogin',
    });
    expect(itemOf((await read()).body, 'claude.installation')).toMatchObject({
      category: 'engine',
      status: 'ok',
      messageKey: 'engines.claude.health.installation',
    });
  });

  it('refuses the active probe to whoever is not an operator — S-102', async () => {
    const response = await http()
      .post('/engines/claude/diagnostics/probe')
      .set('authorization', `Bearer ${somebody}`);

    expect(response.status).toBe(403);
    expect(response.body.error).toMatchObject({
      code: 'FORBIDDEN',
      messageKey: 'diagnostics.error.operatorRequired',
    });
    expect((await http().post('/engines/claude/diagnostics/probe')).status).toBe(401);
  });

  it('runs the probe for the operator, and writes the engine, the result and the duration — S-104', async () => {
    script = { fixture: 'text-turn' };

    const response = await http()
      .post('/engines/claude/diagnostics/probe')
      .set('authorization', `Bearer ${operator}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ result: 'ok', at: expect.any(String) });
    const rows = (
      await pool().query<{ details: Record<string, unknown> }>(
        `SELECT "details" FROM "audit_events" WHERE "kind" = 'engine.diagnosticsProbed'`,
      )
    ).rows;
    expect(rows).toHaveLength(1);
    expect(rows[0]?.details).toMatchObject({
      engine: 'claude',
      result: 'ok',
      durationMs: expect.any(Number),
    });
    expect(JSON.stringify(rows[0])).not.toMatch(/Reply with|ready/i);
  });

  it('refuses a seventh "check again" in a minute, with Retry-After — S-88', async () => {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      expect((await run(['gateway'], somebody)).status).toBe(200);
    }

    const refused = await run(['gateway'], somebody);
    expect(refused.status).toBe(429);
    expect(Number(refused.headers['retry-after'])).toBeGreaterThan(0);
    expect(refused.body.error).toMatchObject({
      code: 'RATE_LIMITED',
      params: { scope: 'health', limit: 6 },
    });
    expect((await read(somebody)).status).toBe(200);
  });

  it('refuses a check that does not exist, and a body that is not one', async () => {
    expect((await run(['nope'], stranger)).status).toBe(400);
    expect(
      (
        await http()
          .post('/diagnostics/health/run')
          .set('authorization', `Bearer ${stranger}`)
          .send({ checks: 'database' })
      ).status,
    ).toBe(400);
  });

  it('keeps the public GET /health exactly as it was — S-106', async () => {
    const response = await http().get('/health');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ status: 'up', database: 'up' });
  });

  it('fails the identity item when the provider stops answering — S-97', async () => {
    const token = await anyone();
    await identity.stop();

    const item = itemOf((await run(['identity'], token)).body, 'identity');
    expect(item).toMatchObject({
      status: 'fail',
      reason: 'HEALTH_IDENTITY_UNREACHABLE',
      fixKey: 'diagnostics.fix.identityUnreachable',
    });
  });

  it('fails the database item, and the public GET /health says 503 and nothing more — S-90, S-106', async () => {
    const token = await anyone();
    // The idle connections of the pool die with the database and emit `error`: the product's own
    // listener (DatabaseLifecycle) must hold, or the unheard event fails the run.
    await database.stop();
    databaseStopped = true;

    const report = await run(['database'], token);
    expect(report.status).toBe(200);
    expect(itemOf(report.body, 'database')).toMatchObject({
      status: 'fail',
      reason: 'HEALTH_DATABASE_UNREACHABLE',
      messageKey: 'diagnostics.reason.databaseUnreachable',
      fixKey: 'diagnostics.fix.databaseUnreachable',
    });

    const health = await http().get('/health');
    expect(health.status).toBe(503);
    expect(health.headers['retry-after']).toBeDefined();
    expect(health.body).toEqual({ status: 'down', database: 'down' });
  });
});
