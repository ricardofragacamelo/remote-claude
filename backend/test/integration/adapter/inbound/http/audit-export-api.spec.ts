import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { AUDIT_EVENT_REPOSITORY, AUDIT_EXPORT_LIMIT, AUDIT_REPOSITORY } from '@application/audit';
import type { AuditRepository } from '@application/audit';
import { DrizzleAuditEventRepository } from '@adapter/outbound/persistence/audit/drizzle-audit-event.repository';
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
import { SwitchableAuditEvents } from '../../../../support/fakes/switchable-audit-events';

const MINE = '01J0ABCDEFGHJKMNPQRSTVWXYZ';
const THEIRS = '01J0ABCDEFGHJKMNPQRSTVWXY1';
const T0 = Date.UTC(2026, 11, 5, 10, 0, 0);

/**
 * The trail as a file, through its HTTP surface — plan 14, B-31, ADR-026. The guard, the pipe, the
 * filter, the stream and PostgreSQL are the real ones.
 */
describe('exporting the trail over HTTP', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let facts: SwitchableAuditEvents;
  let minted = 0;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity, (builder) =>
      builder.overrideProvider(AUDIT_EVENT_REPOSITORY).useFactory({
        inject: [PERSISTENCE_CONTEXT],
        factory: (context: PersistenceContext) =>
          new SwitchableAuditEvents(new DrizzleAuditEventRepository(context)),
      }),
    );
    facts = harness.app.get(AUDIT_EVENT_REPOSITORY);
    token = await identity.accessToken({ subject: SUBJECT });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    facts.failure = null;
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    for (const table of ['audit_entries', 'audit_events']) {
      await db.execute(sql.raw(`ALTER TABLE "${table}" DISABLE TRIGGER USER`));
      await db.execute(sql.raw(`TRUNCATE TABLE "${table}"`));
      await db.execute(sql.raw(`ALTER TABLE "${table}" ENABLE TRIGGER USER`));
    }
  });

  const get = (path: string, query: Record<string, string> = {}) =>
    request(harness.app.getHttpServer())
      .get(path)
      .query(query)
      .set('authorization', `Bearer ${token}`)
      .buffer(true)
      .parse((response, done) => {
        let text = '';
        response.setEncoding('utf8');
        response.on('data', (chunk: string) => (text += chunk));
        response.on('end', () => done(null, text));
      });

  async function write(draft: Partial<AuditEntryDraft> = {}): Promise<string> {
    minted += 1;
    const id = `01JF${String(minted).padStart(22, '0')}`;
    await harness.app.get<AuditRepository>(AUDIT_REPOSITORY).append(
      AuditEntry.record({
        id,
        userId: UserId.create(SUBJECT),
        sessionId: SessionId.create(MINE),
        toolUseId: `tu-${String(minted)}`,
        toolName: 'Bash',
        toolKind: 'shell',
        input: { command: `echo ${String(minted)}` },
        decision: 'recorded',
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

  async function exportedFacts(): Promise<{ details: unknown }[]> {
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    const rows = await db.execute(
      sql`SELECT details FROM audit_events WHERE kind = 'audit.exported' ORDER BY seq`,
    );
    return rows.rows as { details: unknown }[];
  }

  it('JSON Lines carries exactly the invocations the list brings, newest first — S-127', async () => {
    await write();
    await write();
    await write({ toolKind: 'file.read', toolName: 'Read', input: { file_path: '/srv/app/a.ts' } });

    const exported = await get('/audit/export', { format: 'jsonl', kind: 'shell' });
    const list = await request(harness.app.getHttpServer())
      .get('/audit/timeline')
      .query({ kind: 'shell', types: 'invocations' })
      .set('authorization', `Bearer ${token}`);

    expect(exported.status).toBe(200);
    expect(exported.headers['content-type']).toContain('application/x-ndjson');
    expect(exported.headers['content-disposition']).toContain('audit-trail.jsonl');
    const lines = String(exported.body)
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line) as { id: string });
    expect(lines.map((line) => line.id)).toEqual(
      (list.body.items as { invocation: { id: string } }[]).map((item) => item.invocation.id),
    );
  });

  it('CSV has its header and neutralises a cell a spreadsheet would run — S-130', async () => {
    await write({ input: { command: '=HYPERLINK("http://x")' } });

    const exported = await get('/audit/export', { format: 'csv' });

    expect(exported.headers['content-type']).toContain('text/csv');
    const [header, row] = String(exported.body).split('\r\n');
    expect(header).toBe(
      'at,id,sessionId,folder,kind,tool,decision,outcome,durationMs,exitCode,input',
    );
    expect(row).toContain('shell,Bash,notAsked');
    expect(row).toContain('"{""command"":""=HYPERLINK(\\""http://x\\"")""}"');
  });

  it('records audit.exported before the first byte, with the filter and the count; twice is two facts — S-129, S-133', async () => {
    await write();

    const first = await get('/audit/export', { format: 'jsonl', kind: 'shell' });
    const second = await get('/audit/export', { format: 'jsonl', kind: 'shell' });

    expect(first.body).toEqual(second.body);
    expect(await exportedFacts()).toEqual([
      { details: { format: 'jsonl', count: 1, filter: { kind: 'shell' } } },
      { details: { format: 'jsonl', count: 1, filter: { kind: 'shell' } } },
    ]);
  });

  it('a trail that cannot record the export exports nothing — S-129', async () => {
    await write();
    facts.failure = new Error('the trail is down');

    const refused = await request(harness.app.getHttpServer())
      .get('/audit/export')
      .query({ format: 'csv' })
      .set('authorization', `Bearer ${token}`);

    expect(refused.status).toBe(500);
    expect(refused.body.error).toMatchObject({
      code: 'INTERNAL_ERROR',
      messageKey: 'audit.error.exportUnrecorded',
    });
  });

  it('a file.read carries only what the screen shows of it — S-131', async () => {
    await write({
      toolKind: 'file.read',
      toolName: 'Read',
      input: { file_path: '/srv/app/a.ts', offset: 10, limit: 20, secret: 'never' },
    });

    const exported = await get('/audit/export', { format: 'jsonl' });

    expect(String(exported.body)).toContain('/srv/app/a.ts');
    expect(String(exported.body)).not.toContain('never');
  });

  it('past the ceiling is 422 with the ceiling and the count, before a byte; somebody else`s session 403 — S-128, S-134', async () => {
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    // In batches: one statement of ten thousand rows can pass the pool's 10 s `statement_timeout`
    // while the whole suite shares the database under coverage.
    for (let from = 1; from <= AUDIT_EXPORT_LIMIT + 1; from += 2_500) {
      await db.execute(sql`
        INSERT INTO "audit_entries" ("id", "user_id", "session_id", "tool_name", "input", "decision", "at")
        SELECT 'BIG' || lpad(n::text, 23, '0'), ${SUBJECT}, ${MINE}, 'Bash', '{}'::jsonb, 'recorded',
               now() - (n || ' seconds')::interval
        FROM generate_series(${from}::int, ${Math.min(from + 2_499, AUDIT_EXPORT_LIMIT + 1)}::int) AS n
      `);
    }
    await db.execute(sql`
      INSERT INTO "audit_entries" ("id", "user_id", "session_id", "tool_name", "input", "decision", "at")
      VALUES ('01JF0000000000000000000T01', 'auth|other', ${THEIRS}, 'Bash', '{}'::jsonb, 'recorded', now())
    `);

    const tooLarge = await request(harness.app.getHttpServer())
      .get('/audit/export')
      .query({ format: 'jsonl' })
      .set('authorization', `Bearer ${token}`);
    const foreign = await request(harness.app.getHttpServer())
      .get('/audit/export')
      .query({ format: 'jsonl', sessionId: THEIRS })
      .set('authorization', `Bearer ${token}`);

    expect(tooLarge.status).toBe(422);
    expect(tooLarge.body.error).toMatchObject({
      code: 'AUDIT_EXPORT_TOO_LARGE',
      params: { limit: AUDIT_EXPORT_LIMIT, count: AUDIT_EXPORT_LIMIT + 1 },
    });
    expect(foreign.status).toBe(403);
    expect(await exportedFacts()).toEqual([]);
  });

  it('refuses a format it does not write', async () => {
    const refused = await request(harness.app.getHttpServer())
      .get('/audit/export')
      .query({ format: 'xlsx' })
      .set('authorization', `Bearer ${token}`);

    expect(refused.status).toBe(400);
  });
});
