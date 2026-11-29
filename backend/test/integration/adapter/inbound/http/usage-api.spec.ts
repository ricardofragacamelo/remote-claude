import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import type { QueryFactory } from '@adapter/outbound/engines/claude/query.factory';
import { USAGE_REPOSITORY } from '@application/usage';
import type { UsageRepository } from '@application/usage';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
import type { ScriptOptions } from '../../../../fakes/agent-sdk/scripted-query';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { aTurn } from '../../../../support/usage/usage-fixtures';
import { insertBulkTurns, removeBulkTurns } from '../../../../support/usage-integration-db';

/** Somebody else, signed in, whose usage the suite's subject must never read. */
const OTHER = 'auth|other';

/** The folder a spreadsheet would run as a formula, with a comma and a quote besides (S-49, S-50). */
const FORMULA_FOLDER = '=cmd,"x"';

const NOVEMBER = 'from=2026-11-01&to=2026-11-30&tz=UTC';

/** Every route of the screen, each with the method it answers. */
const ROUTES: readonly (readonly ['get' | 'put', string])[] = [
  ['get', '/usage/summary'],
  ['get', '/usage/timeseries'],
  ['get', '/usage/breakdown?dimension=folder'],
  ['get', '/usage/facets'],
  ['get', '/usage/sessions/api-session'],
  ['get', '/usage/conversations/claude/conv-1'],
  ['get', '/usage/export.csv'],
  ['get', '/usage/settings'],
  ['put', '/usage/settings'],
];

/** The body of a response as the bytes the server wrote — a BOM included, which a text parser strips. */
function rawBody(
  response: http.IncomingMessage,
  done: (error: Error | null, body: Buffer) => void,
) {
  const chunks: Buffer[] = [];
  response.on('data', (chunk: Buffer) => chunks.push(chunk));
  response.on('end', () => {
    done(null, Buffer.concat(chunks));
  });
}

/**
 * `/usage/*` and the rate limits of the account through the real application — the guard, the
 * pipes, the filter, the streaming of the CSV — with the turns seeded in a real PostgreSQL
 * (plan 16, B-10, B-11, B-13).
 */
describe('the routes of usage and cost — plan 16, F1', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let script: ScriptOptions = { fixture: 'text-turn' };

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    const createQuery: QueryFactory = (params) => scriptedSdk(script).createQuery(params);
    harness = await startTestApp(
      database.url,
      identity,
      (builder) => builder.overrideProvider(QUERY_FACTORY).useValue(createQuery),
      writeTestAllowlist([SUBJECT]),
    );
    token = await identity.accessToken({ subject: SUBJECT });

    const repository = harness.app.get<UsageRepository>(USAGE_REPOSITORY);
    await repository.record(
      aTurn({
        turnId: 'api-1',
        userId: SUBJECT,
        sessionId: 'api-session',
        workspacePath: FORMULA_FOLDER,
        completedAt: new Date('2026-11-10T10:00:00.000Z'),
      }),
    );
    await repository.record(
      aTurn({
        turnId: 'api-2',
        userId: SUBJECT,
        sessionId: 'api-session',
        workspacePath: '/srv/plain',
        completedAt: new Date('2026-11-11T10:00:00.000Z'),
      }),
    );
    await repository.record(
      aTurn({
        turnId: 'api-other',
        userId: OTHER,
        sessionId: 'other-session',
        conversationId: 'other-conv',
        completedAt: new Date('2026-11-10T10:00:00.000Z'),
      }),
    );
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  const server = () => harness.app.getHttpServer() as http.Server;
  const db = (): PersistenceContext['db'] =>
    harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
  const get = (path: string, bearer: string = token) =>
    request(server()).get(path).set('authorization', `Bearer ${bearer}`);
  const put = (path: string, body: object, bearer: string = token) =>
    request(server()).put(path).set('authorization', `Bearer ${bearer}`).send(body);

  it('refuses every route without a credential — S-48', async () => {
    for (const [method, path] of ROUTES) {
      const response = await request(server())[method](path);
      expect(response.status, `${method} ${path}`).toBe(401);
    }
  });

  it('answers the summary of the caller alone — S-40', async () => {
    const response = await get(`/usage/summary?${NOVEMBER}`);

    expect(response.status).toBe(200);
    expect(response.body).toMatchObject({ timeZone: 'UTC', from: '2026-11-01', to: '2026-11-30' });
    expect(response.body.totals).toMatchObject({ turns: 2 });
  });

  it('answers the series, the breakdown and the facets', async () => {
    const series = await get(`/usage/timeseries?${NOVEMBER}&granularity=week`);
    const breakdown = await get(
      `/usage/breakdown?${NOVEMBER}&dimension=folder&sort=name&order=asc`,
    );
    const facets = await get(`/usage/facets?${NOVEMBER}`);

    expect(series.status).toBe(200);
    expect(series.body).toMatchObject({ granularity: 'week', models: ['opus'], others: false });
    expect(breakdown.status).toBe(200);
    expect(breakdown.body.rows.map((row: { key: string }) => row.key)).toEqual([
      '/srv/plain',
      FORMULA_FOLDER,
    ]);
    expect(facets.body).toEqual({ models: ['opus'], folders: ['/srv/plain', FORMULA_FOLDER] });
  });

  it('answers the detail of a session and of a conversation of the caller', async () => {
    const session = await get('/usage/sessions/api-session');
    const conversation = await get('/usage/conversations/claude/conv-1');

    expect(session.status).toBe(200);
    expect(session.body).toMatchObject({ kind: 'session', sessionId: 'api-session' });
    expect(session.body.turns).toHaveLength(2);
    expect(conversation.status).toBe(200);
    expect(conversation.body).toMatchObject({ kind: 'conversation', conversationId: 'conv-1' });
  });

  it('refuses the detail of somebody else, and says when there is none at all — S-41', async () => {
    const theirs = await get('/usage/sessions/other-session');
    const theirConversation = await get('/usage/conversations/claude/other-conv');
    const nobodys = await get('/usage/sessions/no-such-session');

    expect(theirs.status).toBe(403);
    expect(theirs.body.error.code).toBe('FORBIDDEN');
    expect(theirConversation.status).toBe(403);
    expect(nobodys.status).toBe(404);
    expect(nobodys.body.error.code).toBe('NOT_FOUND');
  });

  it('reports every invalid field of a query at once — S-37', async () => {
    const response = await get(
      '/usage/breakdown?dimension=planet&sort=bogus&limit=0&from=2026-11-20&to=2026-11-10&tz=Mars/Olympus',
    );

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
    expect(response.body.error.details.map((detail: { field: string }) => detail.field)).toEqual(
      expect.arrayContaining(['dimension', 'sort', 'limit', 'tz', 'from']),
    );
  });

  it('refuses a period past three years with USAGE_RANGE_TOO_LONG — S-36', async () => {
    const response = await get('/usage/summary?from=2020-01-01&to=2026-11-01');

    expect(response.status).toBe(422);
    expect(response.body.error.code).toBe('USAGE_RANGE_TOO_LONG');
  });

  describe('export.csv', () => {
    const exported = (query: string) =>
      get(`/usage/export.csv?${query}`)
        .buffer(true)
        .parse((response, done) => rawBody(response as unknown as http.IncomingMessage, done));

    it('streams a CSV: BOM, header, CRLF, a formula neutralised and quoted — S-49, S-50', async () => {
      const response = await exported(NOVEMBER);
      const text = (response.body as Buffer).toString('utf8');
      const lines = text.split('\r\n');

      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toBe('text/csv; charset=utf-8');
      expect(response.headers['content-disposition']).toContain(
        'filename="usage-2026-11-01-2026-11-30-UTC-turn.csv"',
      );
      expect(text.startsWith('\uFEFFcompletedAt,turnId,')).toBe(true);
      expect(lines).toHaveLength(4);
      expect(lines[3]).toBe('');
      expect(lines[1]).toContain(`,"'=cmd,""x""",`);
      expect(text).not.toContain('api-other');
    });

    it('exports by day too', async () => {
      const response = await exported(`${NOVEMBER}&level=day`);
      const lines = (response.body as Buffer).toString('utf8').split('\r\n');

      expect(response.status).toBe(200);
      expect(lines[0]).toMatch(/^\uFEFFday,folder,model,turns,/);
      expect(lines[1]).toMatch(/^2026-11-10,"'=cmd,""x""",opus,1,/);
    });

    describe('past what a request may carry', () => {
      beforeAll(async () => {
        await insertBulkTurns(db(), {
          prefix: 'ceiling',
          count: 100_001,
          userId: SUBJECT,
          folder: '/bulk',
          start: new Date('2026-06-01T00:00:00.000Z'),
          recordedAt: new Date('2026-06-01T00:00:00.000Z'),
          withModel: false,
        });
      });

      afterAll(async () => {
        await removeBulkTurns(db(), 'ceiling');
      });

      it('refuses an export of more than a hundred thousand rows before the first byte — S-51', async () => {
        const response = await get('/usage/export.csv?from=2026-06-01&to=2026-06-30&tz=UTC');

        expect(response.status).toBe(422);
        expect(response.body.error.code).toBe('USAGE_EXPORT_TOO_LARGE');
      });

      it('keeps answering when a client goes away in the middle of an export — S-53', async () => {
        const address = server().address() as { port: number };

        await new Promise<void>((resolve, reject) => {
          const outgoing = http.get(
            {
              host: '127.0.0.1',
              port: address.port,
              path: '/usage/export.csv?from=2026-06-01&to=2026-06-01&tz=UTC',
              headers: { authorization: `Bearer ${token}` },
            },
            (response) => {
              response.once('data', () => {
                outgoing.destroy();
                resolve();
              });
            },
          );
          outgoing.on('error', (error) => {
            if (!outgoing.destroyed) reject(error);
          });
        });

        const after = await get(`/usage/summary?${NOVEMBER}`);
        expect(after.status).toBe(200);
        expect(after.body.totals.turns).toBe(2);
      });
    });
  });

  describe('settings', () => {
    const SETTER = 'auth|settings-api';

    it('answers no zone and no rate before any was saved, then what was saved', async () => {
      const bearer = await identity.accessToken({ subject: SETTER });

      const before = await get('/usage/settings', bearer);
      const saved = await put(
        '/usage/settings',
        {
          timeZone: 'America/Sao_Paulo',
          rate: { currency: 'BRL', value: '5.4321', informedOn: '2026-11-29' },
        },
        bearer,
      );
      const after = await get('/usage/settings', bearer);

      expect(before.body).toEqual({ timeZone: null, rate: null });
      expect(saved.status).toBe(200);
      expect(after.body).toEqual({
        timeZone: 'America/Sao_Paulo',
        rate: { currency: 'BRL', value: '5.4321', informedOn: '2026-11-29' },
      });
    });

    it('refuses a zone the database does not know with INVALID_INPUT — S-63', async () => {
      const response = await put('/usage/settings', { timeZone: 'Mars/Olympus', rate: null });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_INPUT');
    });

    it.each([
      ['a rate of zero', { currency: 'BRL', value: '0', informedOn: '2026-11-29' }],
      ['seven places', { currency: 'BRL', value: '1.1234567', informedOn: '2026-11-29' }],
      ['a currency in lower case', { currency: 'brl', value: '5', informedOn: '2026-11-29' }],
      ['a day that does not exist', { currency: 'BRL', value: '5', informedOn: '2026-02-30' }],
    ])('refuses a manual rate with %s — S-65', async (_, rate) => {
      const response = await put('/usage/settings', { timeZone: 'UTC', rate });

      expect(response.status).toBe(400);
      expect(response.body.error.code).toBe('INVALID_INPUT');
    });
  });

  describe('the rate limits of the account', () => {
    const rateLimits = () => get('/engines/claude/usage/rate-limits');

    it('applies to an account that has not said anything yet', async () => {
      const response = await rateLimits();

      expect(response.status).toBe(200);
      expect(response.body).toMatchObject({ applicable: true, windows: expect.any(Array) });
    });

    it('does not apply to an account billed through a cloud provider — S-58', async () => {
      script = { fixture: 'text-turn', initialization: { account: { apiProvider: 'bedrock' } } };
      expect((await get('/engines/claude/account?refresh=true')).status).toBe(200);

      const response = await rateLimits();

      expect(response.body).toEqual({ applicable: false, windows: [] });
    });

    it('applies again once the account is a subscription — S-58', async () => {
      script = { fixture: 'text-turn' };
      expect((await get('/engines/claude/account?refresh=true')).status).toBe(200);

      expect((await rateLimits()).body).toMatchObject({ applicable: true });
    });
  });
});
