import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

import { LOG_STORE } from '@application/diagnostics';
import type { LogStore } from '@application/diagnostics';
import { LOGGER, type Logger } from '@shared/logging/logger';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

/** Somebody signed in who does not operate the installation. */
const SOMEBODY = 'auth|somebody';

const JWT =
  'eyJhbGciOiJSUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJhdXRofDQyIn0.c2lnbmF0dXJlLWZvci10aGUtdGVzdA';

/** What a suite of the logs runs with: one operator, the backend born at `info`, the product's buffer. */
const DIAGNOSTICS_ENVIRONMENT = {
  RC_OPERATOR_SUBS: SUBJECT,
  LOG_LEVEL: 'info',
  RC_LOG_BUFFER_BYTES: String(32 * 1024 * 1024),
};

/** Every route of the logs, as a request builder and its method. */
const ROUTES: readonly (readonly ['get' | 'put' | 'delete', string])[] = [
  ['get', '/diagnostics/capabilities'],
  ['get', '/diagnostics/logs'],
  ['get', '/diagnostics/logs/facets'],
  ['get', '/diagnostics/logs/traces/t-1'],
  ['get', '/diagnostics/logs/export'],
  ['get', '/diagnostics/log-level'],
  ['put', '/diagnostics/log-level'],
  ['delete', '/diagnostics/log-level'],
];

/** The routes that serve lines of the log. */
const READS: readonly string[] = [
  '/diagnostics/logs',
  '/diagnostics/logs/facets',
  '/diagnostics/logs/traces/trace-planted',
  '/diagnostics/logs/export',
];

/**
 * The backend's own log, read back — plan 18, B-12…B-15, against the real application: the guard,
 * the filter, the interceptor, the buffer fed by the very logger of the application, and the trail
 * in a real PostgreSQL.
 */
describe('the routes of the logs — plan 18, F1', () => {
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
      DIAGNOSTICS_ENVIRONMENT,
    );
    operator = await identity.accessToken({ subject: SUBJECT });
    somebody = await identity.accessToken({ subject: SOMEBODY });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  const logger = (app: TestApp = harness): Logger => app.app.get<Logger>(LOGGER);
  const store = (app: TestApp = harness): LogStore => app.app.get<LogStore>(LOG_STORE);
  const get = (path: string, token: string = operator, app: TestApp = harness) =>
    request(app.app.getHttpServer())
      .get(path)
      .set({ authorization: `Bearer ${token}` });

  /** Every line the buffer holds whose raw text has `needle`. */
  const heldWith = (needle: string, app: TestApp = harness): number =>
    [...store(app).scan({ direction: 'forward', from: 0 })].filter((line) =>
      JSON.stringify(line.decode()).includes(needle),
    ).length;

  /** Writes a line with a secret of every shape, under a trace of its own. */
  const plant = (): void => {
    logger().info(
      {
        op: 'test.plant',
        module: 'diagnostics-suite',
        traceId: 'trace-planted',
        password: 'hunter2-planted',
        url: `/callback?access_token=${JWT}`,
      },
      `planted Bearer ${JWT} marker-planted`,
    );
  };

  describe('who may ask', () => {
    it.each(ROUTES)('%s %s without a credential is 401 — S-49', async (method, path) => {
      const response = await request(harness.app.getHttpServer())
        [method](path)
        .send({ level: 'debug' });

      expect(response.status).toBe(401);
      expect(response.body.error.code).toBe('UNAUTHENTICATED');
    });

    it('tells the operator they are one, with the level and the buffer — S-06', async () => {
      const response = await get('/diagnostics/capabilities');

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({
        operator: true,
        operatorsConfigured: true,
        logLevel: { current: 'info', configured: 'info', elevatedSince: null, changedBy: null },
        buffer: { enabled: true, evicted: 0, startedAt: expect.any(String) },
      });
      expect(response.body.buffer.bytes).toBeGreaterThan(0);
    });

    it('tells anybody else only that they are not one — S-06', async () => {
      const response = await get('/diagnostics/capabilities', somebody);

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ operator: false, operatorsConfigured: true });
    });

    it.each(READS)(
      'serves no line of %s to whoever is not an operator — S-08, S-35',
      async (path) => {
        plant();

        const response = await get(path, somebody);

        expect(response.status).toBe(403);
        expect(response.body.error).toMatchObject({
          code: 'FORBIDDEN',
          messageKey: 'diagnostics.error.operatorRequired',
        });
        expect(JSON.stringify(response.body)).not.toContain('planted');
      },
    );

    it('makes nobody an operator by a role, a group or a permission of the provider — S-09', async () => {
      const claimed = await identity.accessToken({
        subject: SOMEBODY,
        extraClaims: {
          roles: ['operator'],
          groups: ['operators'],
          permissions: ['diagnostics:read'],
        },
      });

      expect((await get('/diagnostics/capabilities', claimed)).body.operator).toBe(false);
      expect((await get('/diagnostics/logs', claimed)).status).toBe(403);
    });
  });

  describe('the page, the facets and the trace', () => {
    it('serves the planted line redacted, everywhere — S-31, S-32, S-33', async () => {
      plant();

      const page = await get('/diagnostics/logs?op=test.plant&limit=1');
      const trace = await get('/diagnostics/logs/traces/trace-planted');
      const facets = await get('/diagnostics/logs/facets?module=diagnostics-suite');
      const exported = await get('/diagnostics/logs/export?op=test.plant');

      for (const response of [page, trace, facets, exported]) {
        expect(response.status).toBe(200);
        expect(response.text).not.toContain(JWT);
        expect(response.text).not.toContain('hunter2');
      }

      const [entry] = page.body.entries;
      expect(entry).toMatchObject({
        msg: 'planted Bearer [REDACTED] marker-planted',
        op: 'test.plant',
        module: 'diagnostics-suite',
        traceId: 'trace-planted',
        fields: { password: '[REDACTED]', url: '/callback?access_token=[REDACTED]' },
        redacted: 3,
        truncated: false,
        unparsed: false,
      });
      expect(trace.body.entries.length).toBeGreaterThan(0);
      expect(facets.body.ops).toContainEqual({ value: 'test.plant', count: expect.any(Number) });
    });

    it('shows the operator every user’s lines, and filters by user — S-38', async () => {
      logger().info({ op: 'test.user', userId: 'auth|first' }, 'of the first');
      logger().info({ op: 'test.user', userId: 'auth|second' }, 'of the second');

      const all = await get('/diagnostics/logs?op=test.user');
      const one = await get('/diagnostics/logs?op=test.user&userId=auth%7Csecond');

      expect(all.body.entries.map((entry: { userId: string }) => entry.userId)).toEqual([
        'auth|first',
        'auth|second',
      ]);
      expect(one.body.entries.map((entry: { msg: string }) => entry.msg)).toEqual([
        'of the second',
      ]);
    });

    it('pages with the cursors it hands out, and ends at the newest', async () => {
      for (let n = 1; n <= 5; n += 1) logger().info({ op: 'test.page' }, `page ${String(n)}`);

      const newest = await get('/diagnostics/logs?op=test.page&limit=2');
      const older = await get(
        `/diagnostics/logs?op=test.page&limit=2&before=${newest.body.prevCursor as string}`,
      );
      const after = await get(
        `/diagnostics/logs?op=test.page&limit=10&after=${older.body.nextCursor as string}`,
      );

      expect(newest.body.entries.map((entry: { msg: string }) => entry.msg)).toEqual([
        'page 4',
        'page 5',
      ]);
      expect(newest.body.nextCursor).toBeNull();
      expect(older.body.entries.map((entry: { msg: string }) => entry.msg)).toEqual([
        'page 2',
        'page 3',
      ]);
      expect(after.body.entries.map((entry: { msg: string }) => entry.msg)).toEqual([
        'page 4',
        'page 5',
      ]);
      expect(newest.body.lastCursor).toMatch(/^[a-z0-9]+\.\d+$/);
    });

    it('starts from the oldest with `reset` for a cursor of an earlier run — S-15', async () => {
      const response = await get('/diagnostics/logs?after=e7.4120&limit=1');

      expect(response.status).toBe(200);
      expect(response.body.reset).toBe(true);
      expect(response.body.prevCursor).toBeNull();
    });

    it.each(['nonsense', 'e7.0', 'e7.-3'])(
      'refuses the malformed cursor %j — S-16',
      async (cursor) => {
        const response = await get(`/diagnostics/logs?after=${cursor}`);

        expect(response.status).toBe(400);
        expect(response.body.error).toMatchObject({
          code: 'INVALID_INPUT',
          messageKey: 'diagnostics.error.invalidCursor',
        });
      },
    );

    it('refuses a forged cursor — of this run, naming a line never written — S-16', async () => {
      const forged = `${store().epoch}.${String(store().stats().lastSeq + 1_000)}`;

      const response = await get(`/diagnostics/logs?before=${forged}`);

      expect(response.status).toBe(400);
      expect(response.body.error.messageKey).toBe('diagnostics.error.invalidCursor');
    });

    it('answers an empty chain for a trace nobody knows — never 404 — S-40', async () => {
      const response = await get('/diagnostics/logs/traces/nobody-knows-this-one');

      expect(response.status).toBe(200);
      expect(response.body).toEqual({ traceId: 'nobody-knows-this-one', entries: [], pairs: [] });
    });

    it.each([
      ['limit=0', 400],
      ['limit=1001', 400],
      ['limit=1', 200],
      ['limit=1000', 200],
      ['limit=many', 400],
    ])('answers %s with %i — S-41', async (query, status) => {
      const response = await get(`/diagnostics/logs?${query}`);

      expect(response.status).toBe(status);
      if (status === 400) {
        expect(response.body.error.details).toContainEqual(
          expect.objectContaining({ field: 'limit' }),
        );
      }
    });

    it('refuses a period that ends before it starts, naming the field — S-42', async () => {
      const response = await get(
        '/diagnostics/logs?from=2026-11-28T10:00:00.000Z&to=2026-11-28T09:00:00.000Z',
      );

      expect(response.status).toBe(400);
      expect(response.body.error.details).toContainEqual(expect.objectContaining({ field: 'to' }));
    });

    it.each([
      ['an unknown level', 'level=verbose', 'level'],
      ['an unknown level in the list', 'levels=warn,loud', 'levels.1'],
      ['both cursors', 'before=e7.1&after=e7.2', 'before'],
      ['a date that is not one', 'from=yesterday', 'from'],
    ])('refuses %s, naming the field', async (_case, query, field) => {
      const response = await get(`/diagnostics/logs?${query}`);

      expect(response.status).toBe(400);
      expect(response.body.error.details).toContainEqual(expect.objectContaining({ field }));
    });

    it('searches literally, and refuses a search above 200 characters — S-50', async () => {
      logger().info({ op: 'test.search' }, 'a pattern like .* in the text');
      logger().info({ op: 'test.search' }, 'anything else');

      const literal = await get(`/diagnostics/logs?op=test.search&q=${encodeURIComponent('.*')}`);
      const long = await get(`/diagnostics/logs?q=${'x'.repeat(201)}`);

      expect(literal.body.entries.map((entry: { msg: string }) => entry.msg)).toEqual([
        'a pattern like .* in the text',
      ]);
      expect(long.status).toBe(400);
      expect(long.body.error.details).toContainEqual(expect.objectContaining({ field: 'q' }));
    });

    it('reads the log without writing into it what it read — S-25', async () => {
      // At `debug`, where every edge of I/O is logged with its payload: the case the rule is for.
      logger().level = 'debug';
      logger().info({ op: 'test.echo' }, 'echo-marker-once');
      const before = store().stats().lastSeq;

      try {
        for (let n = 0; n < 10; n += 1) {
          await get('/diagnostics/logs?op=test.echo&q=echo-marker-once');
          await get('/diagnostics/logs/traces/echo-trace');
          await get('/diagnostics/logs/facets?q=echo-marker-once');
        }
      } finally {
        logger().level = 'info';
      }

      expect(heldWith('echo-marker-once')).toBe(1);
      const reads = [...store().scan({ direction: 'forward', from: before })]
        .map((line) => line.decode())
        .filter(
          (record) =>
            record.op === 'http.response' &&
            String(record.fields['url']).startsWith('/diagnostics/logs?'),
        );
      expect(reads).toHaveLength(10);
      expect(reads[0]?.fields).toMatchObject({ count: 1, httpStatus: 200 });
      expect(String(reads[0]?.fields['url'])).toContain('q=%5BREDACTED%5D');
    });
  });

  describe('the export', () => {
    it('streams the lines as JSON lines, named by the period, and writes the trail first — S-48', async () => {
      for (let n = 1; n <= 3; n += 1) logger().info({ op: 'test.export' }, `exported ${String(n)}`);

      const response = await get('/diagnostics/logs/export?op=test.export&q=exported');
      const trail = await get('/audit-events?kind=diagnostics.logsExported');

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toMatch(/^application\/x-ndjson/);
      expect(response.headers['content-disposition']).toMatch(
        /^attachment; filename="backend-log-\d{8}T\d+Z-\d{8}T\d+Z\.ndjson"/,
      );
      const lines = response.text
        .trimEnd()
        .split('\n')
        .map((line) => JSON.parse(line) as { msg: string });
      expect(lines.map((line) => line.msg)).toEqual(['exported 1', 'exported 2', 'exported 3']);
      expect(trail.body.events[0]).toMatchObject({
        kind: 'diagnostics.logsExported',
        details: { filter: { op: 'test.export', searched: true }, count: 3, truncated: false },
      });
      expect(JSON.stringify(trail.body)).not.toContain('exported 1');
    });

    it('cuts at twenty thousand lines, the last line saying where — S-47', async () => {
      for (let n = 0; n <= 20_000; n += 1) logger().info({ op: 'test.bulk' }, 'bulk');

      const response = await get('/diagnostics/logs/export?op=test.bulk');
      const lines = response.text.trimEnd().split('\n');

      expect(lines).toHaveLength(20_001);
      expect(JSON.parse(lines.at(-1) ?? '{}')).toEqual({
        type: 'export.truncated',
        count: 20_000,
        limit: 20_000,
      });
    }, 60_000);
  });

  describe('the level in execution', () => {
    it('raises the level with no deadline — the loggers of boot follow — and says who and since when — S-51', async () => {
      const bornAtBoot = logger().child({ module: 'born-at-boot' });
      bornAtBoot.debug({ op: 'test.level' }, 'debug before');

      const raised = await request(harness.app.getHttpServer())
        .put('/diagnostics/log-level')
        .set({ authorization: `Bearer ${operator}` })
        .send({ level: 'debug' });
      bornAtBoot.debug({ op: 'test.level' }, 'debug after');

      expect(raised.status).toBe(200);
      expect(raised.body).toMatchObject({
        current: 'debug',
        configured: 'info',
        changedBy: SUBJECT,
      });
      expect(raised.body.elevatedSince).toEqual(expect.any(String));
      expect((await get('/diagnostics/log-level')).body).toEqual(raised.body);
      expect(heldWith('debug before')).toBe(0);
      expect(heldWith('debug after')).toBe(1);
    });

    it('writes nothing for the level already in force — S-55', async () => {
      const put = () =>
        request(harness.app.getHttpServer())
          .put('/diagnostics/log-level')
          .set({ authorization: `Bearer ${operator}` })
          .send({ level: 'debug' });

      await put();
      await put();
      const trail = await get('/audit-events?kind=diagnostics.logLevelChanged');

      expect(trail.body.events).toHaveLength(1);
    });

    it('goes back to `LOG_LEVEL`, with both changes in the trail — S-52', async () => {
      const reverted = await request(harness.app.getHttpServer())
        .delete('/diagnostics/log-level')
        .set({ authorization: `Bearer ${operator}` });
      const again = await request(harness.app.getHttpServer())
        .delete('/diagnostics/log-level')
        .set({ authorization: `Bearer ${operator}` });
      const trail = await get('/audit-events?kind=diagnostics.logLevelChanged');

      expect(reverted.status).toBe(200);
      expect(reverted.body).toEqual({
        current: 'info',
        configured: 'info',
        elevatedSince: null,
        changedBy: null,
      });
      expect(again.status).toBe(200);
      expect(trail.body.events.map((event: { details: unknown }) => event.details)).toEqual([
        { from: 'debug', to: 'info' },
        { from: 'info', to: 'debug' },
      ]);
    });

    it.each([
      ['a level out of the list', { level: 'verbose' }],
      ['a duration — the level has none', { level: 'debug', durationMinutes: 15 }],
      ['a deadline', { level: 'debug', until: '2026-11-28T12:00:00.000Z' }],
      ['nothing', {}],
    ])('refuses %s — S-53', async (_case, body) => {
      const response = await request(harness.app.getHttpServer())
        .put('/diagnostics/log-level')
        .set({ authorization: `Bearer ${operator}` })
        .send(body);

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_INPUT');
    });

    it('refuses whoever is not an operator — S-54', async () => {
      const response = await request(harness.app.getHttpServer())
        .put('/diagnostics/log-level')
        .set({ authorization: `Bearer ${somebody}` })
        .send({ level: 'trace' });

      expect(response.status).toBe(403);
      expect((await get('/diagnostics/log-level', somebody)).status).toBe(403);
      expect((await get('/diagnostics/log-level')).body.current).toBe('info');
    });
  });

  describe('a restart', () => {
    it('is born at `LOG_LEVEL`, and with the operators of the configuration now — S-57, S-11', async () => {
      await request(harness.app.getHttpServer())
        .put('/diagnostics/log-level')
        .set({ authorization: `Bearer ${operator}` })
        .send({ level: 'trace' });

      const restarted = await startTestApp(
        database.url,
        identity,
        (builder) => builder,
        writeTestAllowlist([SUBJECT, SOMEBODY]),
        DIAGNOSTICS_ENVIRONMENT,
      );
      const withoutMe = await startTestApp(
        database.url,
        identity,
        (builder) => builder,
        writeTestAllowlist([SUBJECT, SOMEBODY]),
        { ...DIAGNOSTICS_ENVIRONMENT, RC_OPERATOR_SUBS: SOMEBODY },
      );

      try {
        expect((await get('/diagnostics/log-level', operator, restarted)).body).toEqual({
          current: 'info',
          configured: 'info',
          elevatedSince: null,
          changedBy: null,
        });
        expect((await get('/diagnostics/logs', operator, withoutMe)).status).toBe(403);
        expect((await get('/diagnostics/logs', somebody, withoutMe)).status).toBe(200);
      } finally {
        await withoutMe.close();
        await restarted.close();
        await request(harness.app.getHttpServer())
          .delete('/diagnostics/log-level')
          .set({ authorization: `Bearer ${operator}` });
      }
    });

    it('with no operator configured, nobody reads, and the answer says why — S-07', async () => {
      const nobody = await startTestApp(
        database.url,
        identity,
        (builder) => builder,
        writeTestAllowlist([SUBJECT]),
        { ...DIAGNOSTICS_ENVIRONMENT, RC_OPERATOR_SUBS: '' },
      );

      try {
        expect((await get('/diagnostics/capabilities', operator, nobody)).body).toEqual({
          operator: false,
          operatorsConfigured: false,
        });
        expect((await get('/diagnostics/logs', operator, nobody)).status).toBe(403);
      } finally {
        await nobody.close();
      }
    });

    it('with the buffer switched off, answers an empty page that says so — S-20', async () => {
      const off = await startTestApp(
        database.url,
        identity,
        (builder) => builder,
        writeTestAllowlist([SUBJECT]),
        { ...DIAGNOSTICS_ENVIRONMENT, RC_LOG_BUFFER_BYTES: '0' },
      );

      try {
        logger(off).info('not kept');
        const page = await get('/diagnostics/logs', operator, off);
        const capabilities = await get('/diagnostics/capabilities', operator, off);

        expect(page.body).toEqual({
          entries: [],
          nextCursor: null,
          prevCursor: null,
          lastCursor: null,
          disabled: true,
        });
        expect(capabilities.body.buffer).toMatchObject({
          enabled: false,
          bytes: 0,
          oldestAt: null,
        });
      } finally {
        await off.close();
      }
    });
  });
});
