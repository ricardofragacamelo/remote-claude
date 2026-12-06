import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { AUDIT_REPOSITORY } from '@application/audit';
import type { AuditRepository } from '@application/audit';
import { AuditEntry } from '@domain/audit';
import type { AuditEntryDraft } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';

const OTHER = 'auth|other';
const MINE = '01J0ABCDEFGHJKMNPQRSTVWXYZ';
const THEIRS = '01J0ABCDEFGHJKMNPQRSTVWXY1';
const T0 = Date.UTC(2026, 11, 5, 10, 0, 0);

/**
 * The trail explained, through its HTTP surface — plan 14, B-15.
 *
 * The guard, the pipe, the filter and PostgreSQL are the real ones: each answer with its status, the
 * cursor and the head as the opaque strings the client keeps, and nothing of somebody else's.
 */
describe('the trail explained over HTTP', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let minted = 0;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    token = await identity.accessToken({ subject: SUBJECT });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    for (const table of ['audit_entries', 'audit_events', 'audit_purges']) {
      await db.execute(sql.raw(`ALTER TABLE "${table}" DISABLE TRIGGER USER`));
      await db.execute(sql.raw(`TRUNCATE TABLE "${table}"`));
      await db.execute(sql.raw(`ALTER TABLE "${table}" ENABLE TRIGGER USER`));
    }
  });

  const get = (path: string, query: Record<string, string> = {}, as: string | null = token) => {
    const call = request(harness.app.getHttpServer()).get(path).query(query);
    return as === null ? call : call.set('authorization', `Bearer ${as}`);
  };

  async function write(
    draft: Partial<AuditEntryDraft> & Pick<AuditEntryDraft, 'decision'>,
  ): Promise<string> {
    minted += 1;
    const id = `01JF${String(minted).padStart(22, '0')}`;
    const concluded = draft.decision === 'concluded';
    await harness.app.get<AuditRepository>(AUDIT_REPOSITORY).append(
      AuditEntry.record({
        id,
        userId: UserId.create(SUBJECT),
        sessionId: SessionId.create(MINE),
        toolUseId: 'tu-1',
        toolName: 'Bash',
        toolKind: 'shell',
        input: concluded ? {} : { command: 'pnpm test' },
        origin: { deviceId: null, ip: null },
        at: new Date(T0 + minted * 1_000),
        link: {
          workspacePath: '/srv/app',
          engine: 'claude',
          conversationId: 'c-1',
          promptId: 'p-1',
        },
        ...draft,
      }),
    );
    return id;
  }

  it('answers 401 to nobody in particular, on every route — S-69', async () => {
    for (const path of [
      '/audit/timeline',
      '/audit/summary',
      '/audit/facets',
      `/audit/invocations/01JF0000000000000000000001`,
      `/audit/events/01JF0000000000000000000001`,
    ]) {
      expect((await get(path, {}, null)).status, path).toBe(401);
    }
  });

  it('the timeline brings one invocation per item, its state derived, and a head — S-27, S-42', async () => {
    await write({ decision: 'recorded', tracksOutcome: true });
    await write({
      decision: 'allowed',
      origin: { deviceId: null, ip: '198.51.100.7' },
      verdict: {
        requestId: 'r',
        auto: false,
        ruleId: null,
        scope: 'once',
        resolvedBy: UserId.create(SUBJECT),
        resolvedFrom: 'web',
      },
    });
    await write({
      decision: 'concluded',
      outcome: { status: 'failed', durationMs: 1200, exitCode: 1 },
    });

    const response = await get('/audit/timeline');

    expect(response.status).toBe(200);
    expect(response.body.items).toHaveLength(1);
    expect(response.body.items[0]).toMatchObject({
      type: 'invocation',
      invocation: {
        sessionId: MINE,
        kind: 'shell',
        subject: { command: 'pnpm test' },
        folder: '/srv/app',
        folderRecorded: true,
        conversation: { engine: 'claude', id: 'c-1' },
        decision: { state: 'allowed', resolvedFrom: 'web' },
        outcome: { state: 'failed', durationMs: 1200, exitCode: 1 },
      },
    });
    // The address of who answered is the detail's, never the list's (S-154).
    expect(JSON.stringify(response.body)).not.toContain('198.51.100.7');
    expect(response.body.head).toMatch(/^a\.\d+\.\d+$/);
    expect(response.body.nextCursor).toBeNull();
  });

  it('the detail tells the story and who answered from where — S-56, S-154', async () => {
    const id = await write({ decision: 'recorded', tracksOutcome: true });
    await write({
      decision: 'allowed',
      origin: { deviceId: null, ip: '198.51.100.7' },
      verdict: {
        requestId: 'r',
        auto: false,
        ruleId: null,
        scope: 'once',
        resolvedBy: UserId.create(SUBJECT),
        resolvedFrom: 'web',
      },
    });

    const response = await get(`/audit/invocations/${id}`);
    const byPair = await get('/audit/invocations', { sessionId: MINE, toolUseId: 'tu-1' });

    expect(response.status).toBe(200);
    expect(response.body.steps.map((step: { step: string }) => step.step)).toEqual([
      'recorded',
      'allowed',
    ]);
    expect(response.body.steps[1]).toMatchObject({ ip: '198.51.100.7', answeredByYou: true });
    expect(byPair.body).toEqual(response.body);
  });

  it('logs each route in debug — filters, count, duration — and never an input of a tool — S-68', async () => {
    await write({ decision: 'recorded', input: { command: 'echo the-secret-word' } });
    const before = harness.log.lines.length;

    await get('/audit/timeline', { q: 'secret' });
    const lines = harness.log.lines.slice(before);

    expect(
      lines.some((line) => line['op'] === 'http.request' || line['op'] === 'http.response'),
    ).toBe(true);
    expect(lines.some((line) => String(line['operation'] ?? '').startsWith('audit.page'))).toBe(
      true,
    );
    expect(JSON.stringify(lines)).not.toContain('the-secret-word');
  });

  it('pages with an opaque cursor, and refuses a cursor of another sort — S-157', async () => {
    for (let index = 0; index < 3; index += 1) {
      await write({ decision: 'recorded', toolUseId: `tu-p${String(index)}` });
    }

    const first = await get('/audit/timeline', { limit: '2', types: 'invocations' });
    const next = await get('/audit/timeline', {
      limit: '2',
      types: 'invocations',
      cursor: first.body.nextCursor,
    });
    const other = await get('/audit/timeline', {
      limit: '2',
      types: 'invocations',
      sort: 'duration',
      cursor: first.body.nextCursor,
    });

    expect(first.body.items).toHaveLength(2);
    expect(next.body.items).toHaveLength(1);
    expect(other.status).toBe(400);
    expect(other.body.error.code).toBe('INVALID_INPUT');
  });

  it.each([
    [{ cursor: 'garbage' }],
    [{ q: 'rm' }],
    [{ limit: '101' }],
    [{ outcome: 'exploded' }],
    [{ from: '2026-12-05T10:00:00Z', to: '2026-12-04T10:00:00Z' }],
    [{ sort: 'loudness' }],
    [{ sessionId: 'not-a-session' }],
  ])('answers 400 INVALID_INPUT to %j — S-39, S-64', async (query) => {
    const response = await get('/audit/timeline', query);

    expect(response.status).toBe(400);
    expect(response.body.error.code).toBe('INVALID_INPUT');
  });

  it('the session of somebody else is FORBIDDEN, on the list and the summary — S-38', async () => {
    await write({
      decision: 'recorded',
      userId: UserId.create(OTHER),
      sessionId: SessionId.create(THEIRS),
    });

    for (const path of ['/audit/timeline', '/audit/summary']) {
      const response = await get(path, { sessionId: THEIRS });
      expect(response.status, path).toBe(403);
      expect(response.body.error.code).toBe('FORBIDDEN');
    }
  });

  it('somebody else`s invocation is 403; one never written 404; one the retention took 410; not a ULID 400 — S-57…S-60', async () => {
    const theirs = await write({
      decision: 'recorded',
      userId: UserId.create(OTHER),
      sessionId: SessionId.create(THEIRS),
      toolUseId: 'tu-x',
    });
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    await db.execute(
      sql`INSERT INTO "audit_purges" ("id", "purge_id", "triggered_by", "trail", "retention_days", "cutoff", "deleted", "at")
          VALUES ('01JF0000000000000000000P01', 'p', 'job', 'entries', 90, '2020-01-01T00:00:00Z', 1, now())`,
    );

    expect((await get(`/audit/invocations/${theirs}`)).status).toBe(403);
    expect((await get('/audit/invocations/01ZZZZZZZZZZZZZZZZZZZZZZZZ')).body.error.code).toBe(
      'AUDIT_ENTRY_NOT_FOUND',
    );
    const purged = await get('/audit/invocations/01ARZ3NDEKTSV4RRFFQ69G5FAV');
    expect(purged.status).toBe(410);
    expect(purged.body.error.code).toBe('AUDIT_ENTRY_PURGED');
    expect(JSON.stringify(purged.body)).not.toMatch(/"deleted"|"count"/);
    expect((await get('/audit/invocations/not-an-id')).status).toBe(400);
  });

  it('the diff of an edit comes from its recorded input, the file before unknown; a command has none — S-123', async () => {
    const edit = await write({
      decision: 'recorded',
      toolUseId: 'tu-edit',
      toolName: 'Edit',
      toolKind: 'file.edit',
      input: { file_path: '/srv/app/a.ts', old_string: 'one', new_string: 'two' },
    });
    const command = await write({ decision: 'recorded', toolUseId: 'tu-shell' });

    const diff = await get(`/audit/invocations/${edit}/diff`);
    const none = await get(`/audit/invocations/${command}/diff`);
    const detail = await get(`/audit/invocations/${edit}`);

    expect(diff.status).toBe(200);
    expect(diff.body).toMatchObject({
      path: '/srv/app/a.ts',
      kind: 'file.edit',
      scope: 'edit',
      before: { state: 'unavailable', reason: 'noSnapshot' },
    });
    expect(none.status).toBe(422);
    expect(none.body.error.code).toBe('DIFF_NOT_APPLICABLE');
    expect(detail.body.sessionLive).toBe(false);
  });

  it('a fact answers the same statuses — S-61', async () => {
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    await db.execute(
      sql`INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
          VALUES ('01JF0000000000000000000E01', ${SUBJECT}, 'device.approved', 'd', 'Pixel 8', now()),
                 ('01JF0000000000000000000E02', ${OTHER}, 'device.approved', 'd', 'Pixel 9', now())`,
    );

    const mine = await get('/audit/events/01JF0000000000000000000E01');
    expect(mine.status).toBe(200);
    expect(mine.body.event).toMatchObject({ kind: 'device.approved', subjectLabel: 'Pixel 8' });
    expect((await get('/audit/events/01JF0000000000000000000E02')).status).toBe(403);
    expect((await get('/audit/events/01JF0000000000000000000E03')).status).toBe(404);
  });

  it('the summary and the facets of a period, zeros when there is nothing — S-49…S-51', async () => {
    const empty = await get('/audit/summary');
    expect(empty.status).toBe(200);
    expect(empty.body).toMatchObject({ total: 0, running: 0, byOutcome: { none: 0 } });

    await write({ decision: 'recorded', tracksOutcome: true });
    const summary = await get('/audit/summary');
    const facets = await get('/audit/facets');

    expect(summary.body).toMatchObject({
      total: 1,
      byDecision: { notAsked: 1 },
      byOutcome: { none: 1 },
    });
    expect(facets.status).toBe(200);
    expect(facets.body.sessions[0]).toMatchObject({
      sessionId: MINE,
      folder: '/srv/app',
      count: 1,
    });
    expect(facets.body.kinds[0]).toMatchObject({ kind: 'shell', count: 1 });
  });

  it('takes the period, the rule and the facets of a period', async () => {
    await write({ decision: 'recorded' });
    const period = { from: new Date(T0).toISOString(), to: new Date(T0 + 3_600_000).toISOString() };

    expect((await get('/audit/timeline', { ...period, ruleId: 'nobody' })).body.items).toEqual([]);
    expect((await get('/audit/facets', period)).body.sessions).toHaveLength(1);
    expect(
      (await get('/audit/facets', { from: new Date(T0 + 7_200_000).toISOString() })).body.sessions,
    ).toEqual([]);
  });

  it('says what it does not know: no conversation, an outcome in the story, a fact in the list', async () => {
    const id = await write({ decision: 'recorded', link: null, toolUseId: 'tu-bare' });
    await write({
      decision: 'concluded',
      toolUseId: 'tu-bare',
      link: null,
      outcome: { status: 'succeeded', durationMs: 4, exitCode: null },
    });
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    await db.execute(
      sql`INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
          VALUES ('01JF0000000000000000000E31', ${SUBJECT}, 'device.approved', 'd', 'Pixel 8', now())`,
    );

    const list = await get('/audit/timeline');
    const detail = await get(`/audit/invocations/${id}`);
    const facets = await get('/audit/facets');

    expect(list.body.items.map((item: { type: string }) => item.type).sort()).toEqual([
      'event',
      'invocation',
    ]);
    expect(detail.body.invocation.conversation).toBeNull();
    expect(detail.body.steps[1].outcome).toEqual({
      status: 'succeeded',
      durationMs: 4,
      exitCode: null,
    });
    expect(facets.body.sessions[0].conversation).toBeNull();
  });

  it('GET /audit-entries answers exactly as before: no outcome line in it — S-70', async () => {
    await write({ decision: 'recorded' });
    await write({
      decision: 'concluded',
      outcome: { status: 'succeeded', durationMs: 1, exitCode: null },
    });

    const response = await get('/audit-entries');

    expect(response.status).toBe(200);
    expect(response.body.entries.map((entry: { decision: string }) => entry.decision)).toEqual([
      'recorded',
    ]);
    expect(Object.keys(response.body.entries[0]).sort()).toEqual(
      [
        'at',
        'decision',
        'id',
        'input',
        'kind',
        'sessionId',
        'toolName',
        'toolUseId',
        'traceId',
        'verdict',
      ].sort(),
    );
  });
});
