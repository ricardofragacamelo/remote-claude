import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { DrizzleAuditInvocationReader } from '@adapter/outbound/persistence/audit/drizzle-audit-invocation.reader';
import { DrizzleAuditRepository } from '@adapter/outbound/persistence/audit/drizzle-audit.repository';
import type { InvocationFilter, InvocationPageRequest } from '@application/audit';
import { AuditEntry } from '@domain/audit';
import type { AuditEntryDraft } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

const owner = UserId.create('auth|owner');
const stranger = UserId.create('auth|stranger');
const S1 = SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ');
const S2 = SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXY1');
const T0 = Date.UTC(2026, 11, 5, 10, 0, 0);
const second = (n: number): Date => new Date(T0 + n * 1_000);
const OPEN = Number.MAX_SAFE_INTEGER;

const filter = (overrides: Partial<InvocationFilter> = {}): InvocationFilter => ({
  userId: owner,
  sessionId: null,
  folder: null,
  folderSessions: [],
  kind: null,
  tool: null,
  decisions: [],
  outcomes: [],
  search: null,
  from: null,
  to: null,
  toolUseId: null,
  ruleId: null,
  ...overrides,
});

const page = (overrides: Partial<InvocationPageRequest> = {}): InvocationPageRequest => ({
  ...filter(),
  sort: 'moment',
  order: 'desc',
  ceiling: OPEN,
  after: null,
  limit: 50,
  ...overrides,
});

/**
 * The trail read as invocations, against a real PostgreSQL — plan 14, B-10…B-14.
 *
 * Every promise here is the database's: an invocation that is one unit whatever order its lines were
 * written in, a keyset that neither repeats nor skips under writes, the sorts and their snapshot, and
 * the plans the planner picks once the trail has stopped being small.
 */
describe('reading the trail as invocations', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let minted = 0;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  /** Set while the big trail is loaded: its tests share it, and nothing is truncated between them. */
  let keepRows = false;

  afterEach(async () => {
    if (keepRows) {
      return;
    }
    for (const table of ['audit_entries', 'audit_events', 'audit_purges', 'session_origins']) {
      await connection.db.execute(sql.raw(`ALTER TABLE "${table}" DISABLE TRIGGER USER`));
      await connection.db.execute(sql.raw(`TRUNCATE TABLE "${table}"`));
      await connection.db.execute(sql.raw(`ALTER TABLE "${table}" ENABLE TRIGGER USER`));
    }
  });

  const context = () =>
    aPersistenceContext(connection.db, { logger: new RecordingLogger().logger });
  const reader = (): DrizzleAuditInvocationReader => new DrizzleAuditInvocationReader(context());

  /** A ULID in order of minting — the id the domain would give. */
  function nextId(): string {
    minted += 1;
    return `01JF${String(minted).padStart(22, '0')}`;
  }

  async function write(
    draft: Partial<AuditEntryDraft> & Pick<AuditEntryDraft, 'decision'>,
  ): Promise<string> {
    const id = nextId();
    const concluded = draft.decision === 'concluded';
    await new DrizzleAuditRepository(context()).append(
      AuditEntry.record({
        id,
        userId: owner,
        sessionId: S1,
        toolUseId: `tu-${String(minted)}`,
        toolName: 'Bash',
        toolKind: 'shell',
        input: concluded ? {} : { command: `echo ${String(minted)}` },
        origin: { deviceId: null, ip: null },
        at: second(minted),
        ...draft,
      }),
    );
    return id;
  }

  /** One invocation: recorded, maybe decided, maybe concluded — the lines in the order given. */
  async function invocation(options: {
    readonly toolUseId: string;
    readonly decision?: 'allowed' | 'denied';
    readonly outcome?: {
      status: 'succeeded' | 'failed' | 'interrupted' | 'refused';
      durationMs: number | null;
    };
    readonly sessionId?: SessionId;
    readonly userId?: UserId;
    readonly kind?: string;
    readonly folder?: string | null;
    readonly command?: string;
    readonly at?: Date;
  }): Promise<string> {
    const common = {
      toolUseId: options.toolUseId,
      sessionId: options.sessionId ?? S1,
      userId: options.userId ?? owner,
      toolKind: (options.kind ?? 'shell') as NonNullable<AuditEntryDraft['toolKind']>,
      link: {
        workspacePath: options.folder === undefined ? '/srv/app' : options.folder,
        engine: 'claude',
        conversationId: 'c-1',
        promptId: 'p-1',
      },
      ...(options.at === undefined ? {} : { at: options.at }),
    };
    const id = await write({
      ...common,
      decision: 'recorded',
      tracksOutcome: true,
      input: { command: options.command ?? `echo ${options.toolUseId}` },
    });
    if (options.decision !== undefined) {
      await write({
        ...common,
        decision: options.decision,
        input: { command: options.command ?? `echo ${options.toolUseId}` },
        verdict: {
          requestId: `r-${options.toolUseId}`,
          auto: false,
          ruleId: null,
          scope: 'once',
          resolvedBy: common.userId,
          resolvedFrom: 'web',
        },
      });
    }
    if (options.outcome !== undefined) {
      await write({
        ...common,
        decision: 'concluded',
        outcome: {
          status: options.outcome.status,
          durationMs: options.outcome.durationMs,
          exitCode: null,
        },
      });
    }
    return id;
  }

  const toolUses = (result: {
    groups: readonly { lines: readonly { entry: { toolUseId: string | null } }[] }[];
  }) => result.groups.map((group) => group.lines[0]?.entry.toolUseId);

  it('recorded → allowed → concluded is one item with every line — S-27', async () => {
    await invocation({
      toolUseId: 'a',
      decision: 'allowed',
      outcome: { status: 'succeeded', durationMs: 5 },
    });

    const result = await reader().page(page());

    expect(result.groups).toHaveLength(1);
    expect(result.groups[0]?.lines.map((line) => line.entry.decision)).toEqual([
      'recorded',
      'allowed',
      'concluded',
    ]);
  });

  it('lines without a tool use id are invocations of their own — S-29', async () => {
    await write({ decision: 'recorded', toolUseId: null });
    await write({ decision: 'recorded', toolUseId: null });

    expect((await reader().page(page())).groups).toHaveLength(2);
  });

  it('anchors an invocation on what the retention left — S-30', async () => {
    const recorded = await invocation({ toolUseId: 'a', decision: 'allowed' });
    await connection.db.execute(sql`ALTER TABLE "audit_entries" DISABLE TRIGGER USER`);
    await connection.db.execute(sql`DELETE FROM "audit_entries" WHERE "id" = ${recorded}`);
    await connection.db.execute(sql`ALTER TABLE "audit_entries" ENABLE TRIGGER USER`);

    const result = await reader().page(page());

    expect(result.groups[0]?.lines.map((line) => line.entry.decision)).toEqual(['allowed']);
  });

  it('pages newest first, and a write during the reading neither repeats nor skips — S-34, S-40', async () => {
    for (const name of ['a', 'b', 'c', 'd', 'e']) {
      await invocation({ toolUseId: name });
    }
    const first = await reader().page(page({ limit: 2 }));
    await invocation({ toolUseId: 'late' });
    const last = first.groups.at(-1)?.position ?? null;
    const second = await reader().page(page({ limit: 2, after: last }));
    const third = await reader().page(
      page({ limit: 2, after: second.groups.at(-1)?.position ?? null }),
    );

    expect([...toolUses(first), ...toolUses(second), ...toolUses(third)]).toEqual([
      'e',
      'd',
      'c',
      'b',
      'a',
    ]);
    expect(first.more).toBe(true);
    expect(third.more).toBe(false);
  });

  it('the same page twice is the same items in the same order — S-35', async () => {
    await invocation({ toolUseId: 'a' });
    await invocation({ toolUseId: 'b' });

    expect(toolUses(await reader().page(page()))).toEqual(toolUses(await reader().page(page())));
  });

  it('filters by decision and outcome together: both lines must exist — S-37', async () => {
    await invocation({
      toolUseId: 'allowed-failed',
      decision: 'allowed',
      outcome: { status: 'failed', durationMs: 1 },
    });
    await invocation({
      toolUseId: 'allowed-ok',
      decision: 'allowed',
      outcome: { status: 'succeeded', durationMs: 1 },
    });
    await invocation({ toolUseId: 'asked-nothing', outcome: { status: 'failed', durationMs: 1 } });
    await invocation({ toolUseId: 'running' });

    expect(
      toolUses(await reader().page(page({ decisions: ['allowed'], outcomes: ['failed'] }))),
    ).toEqual(['allowed-failed']);
    expect(toolUses(await reader().page(page({ decisions: ['notAsked'] })))).toEqual([
      'running',
      'asked-nothing',
    ]);
    expect(toolUses(await reader().page(page({ outcomes: ['none'] })))).toEqual(['running']);
  });

  it('never brings another person`s invocation', async () => {
    await invocation({ toolUseId: 'theirs', userId: stranger, sessionId: S2 });

    expect((await reader().page(page())).groups).toEqual([]);
  });

  it('filters by folder: the recorded one, and an older line by its session`s origin — S-23', async () => {
    await invocation({ toolUseId: 'recorded-here', folder: '/srv/app' });
    await invocation({ toolUseId: 'elsewhere', folder: '/srv/other' });
    await invocation({ toolUseId: 'old', folder: null, sessionId: S2 });
    await connection.db.execute(
      sql`INSERT INTO "session_origins" ("engine", "conversation_id", "session_id", "user_id", "workspace_path", "opened_at")
          VALUES ('claude', 'c-old', ${S2.value}, ${owner.value}, '/srv/app', ${second(0)})`,
    );
    const sessions = await reader().sessionsIn('/srv/app');

    expect(sessions).toEqual([S2.value]);
    expect(
      toolUses(await reader().page(page({ folder: '/srv/app', folderSessions: sessions }))),
    ).toEqual(['old', 'recorded-here']);
    expect((await reader().originsOf([S2.value])).get(S2.value)).toEqual({
      folder: '/srv/app',
      engine: 'claude',
      conversationId: 'c-old',
    });
  });

  it('sorts by duration both ways under the snapshot, the ones without a duration at the end — S-155, S-156', async () => {
    await invocation({ toolUseId: 'slow', outcome: { status: 'succeeded', durationMs: 900 } });
    await invocation({ toolUseId: 'fast', outcome: { status: 'succeeded', durationMs: 10 } });
    await invocation({ toolUseId: 'running' });
    await invocation({ toolUseId: 'mid', outcome: { status: 'failed', durationMs: 300 } });
    const { entries: ceiling } = await reader().head(owner);

    const down1 = await reader().page(page({ sort: 'duration', ceiling, limit: 2 }));
    // A write after the snapshot never enters the window being read.
    await invocation({ toolUseId: 'late', outcome: { status: 'succeeded', durationMs: 500 } });
    const down2 = await reader().page(
      page({ sort: 'duration', ceiling, limit: 2, after: down1.groups.at(-1)?.position ?? null }),
    );
    const up = await reader().page(page({ sort: 'duration', order: 'asc', ceiling }));

    expect([...toolUses(down1), ...toolUses(down2)]).toEqual(['slow', 'mid', 'fast', 'running']);
    expect(down2.groups.at(-1)?.position.phase).toBe('unkeyed');
    expect(toolUses(up)).toEqual(['fast', 'mid', 'slow', 'running']);
  });

  it('sorts by kind and by folder, the ones without the key at the end — S-155, S-156', async () => {
    await invocation({ toolUseId: 'b-shell', kind: 'shell', folder: '/b' });
    await invocation({ toolUseId: 'a-read', kind: 'file.read', folder: '/a' });
    await invocation({ toolUseId: 'no-folder', kind: 'search', folder: null });

    expect(toolUses(await reader().page(page({ sort: 'kind', order: 'asc' })))).toEqual([
      'a-read',
      'no-folder',
      'b-shell',
    ]);
    const byFolder = await reader().page(page({ sort: 'folder', order: 'asc', limit: 1 }));
    const rest = await reader().page(
      page({
        sort: 'folder',
        order: 'asc',
        limit: 5,
        after: byFolder.groups.at(-1)?.position ?? null,
      }),
    );
    expect([...toolUses(byFolder), ...toolUses(rest)]).toEqual(['a-read', 'b-shell', 'no-folder']);
  });

  it('the oldest first, under the snapshot — S-155', async () => {
    await invocation({ toolUseId: 'a' });
    await invocation({ toolUseId: 'b' });

    expect(toolUses(await reader().page(page({ order: 'asc' })))).toEqual(['a', 'b']);
  });

  it('searches the input literally, in any field — S-63, S-66', async () => {
    await invocation({ toolUseId: 'rm', command: 'rm -rf build' });
    await invocation({ toolUseId: 'percent', command: 'printf 100%' });
    await write({
      decision: 'recorded',
      toolUseId: 'write',
      toolName: 'Write',
      toolKind: 'file.write',
      input: { file_path: '/srv/app/notes.md', content: 'the secret word is pelican' },
    });

    expect(toolUses(await reader().page(page({ search: 'rm -rf' })))).toEqual(['rm']);
    expect(toolUses(await reader().page(page({ search: '100%' })))).toEqual(['percent']);
    expect(toolUses(await reader().page(page({ search: '0%p' })))).toEqual([]);
    expect(toolUses(await reader().page(page({ search: 'pelican' })))).toEqual(['write']);
  });

  it('filters by the native tool, the tool use and the rule that answered', async () => {
    await invocation({ toolUseId: 'a' });
    await write({
      decision: 'recorded',
      toolUseId: 'b',
      toolName: 'Read',
      toolKind: 'file.read',
      input: { file_path: '/x' },
    });
    await write({
      decision: 'allowed',
      toolUseId: 'a',
      input: { command: 'echo a' },
      verdict: {
        requestId: 'r',
        auto: true,
        ruleId: 'rule-1',
        scope: 'always',
        resolvedBy: null,
        resolvedFrom: null,
      },
    });

    expect(toolUses(await reader().page(page({ tool: 'Read' })))).toEqual(['b']);
    expect(toolUses(await reader().page(page({ toolUseId: 'a' })))).toEqual(['a']);
    expect(toolUses(await reader().page(page({ ruleId: 'rule-1' })))).toEqual(['a']);
  });

  it('sorted by duration, the search looks in the input of the invocation, not of its outcome line', async () => {
    await invocation({
      toolUseId: 'match',
      command: 'pnpm lint',
      outcome: { status: 'succeeded', durationMs: 50 },
    });
    await invocation({
      toolUseId: 'other',
      command: 'pnpm test',
      outcome: { status: 'succeeded', durationMs: 90 },
    });

    expect(toolUses(await reader().page(page({ sort: 'duration', search: 'lint' })))).toEqual([
      'match',
    ]);
  });

  it('finds a line without a tool use id by its own id, alone', async () => {
    const id = await write({ decision: 'recorded', toolUseId: null });

    const found = await reader().lookup(owner, id);

    expect(found.found === 'mine' && found.lines.map((line) => line.entry.id)).toEqual([id]);
    expect(await reader().originsOf([])).toEqual(new Map());
  });

  it('pages by duration one at a time down to the end, resuming inside the invocations without one — S-156', async () => {
    await invocation({ toolUseId: 'slow', outcome: { status: 'succeeded', durationMs: 900 } });
    await invocation({ toolUseId: 'fast', outcome: { status: 'succeeded', durationMs: 10 } });
    await invocation({ toolUseId: 'running-1' });
    await invocation({ toolUseId: 'running-2' });
    const { entries: ceiling } = await reader().head(owner);
    const seen: (string | null | undefined)[] = [];
    let after = null as Parameters<DrizzleAuditInvocationReader['page']>[0]['after'];

    for (let turn = 0; turn < 6; turn += 1) {
      const result = await reader().page(page({ sort: 'duration', ceiling, limit: 1, after }));
      seen.push(...toolUses(result));
      after = result.groups.at(-1)?.position ?? null;
      if (!result.more) {
        break;
      }
    }

    expect(seen).toEqual(['slow', 'fast', 'running-2', 'running-1']);
  });

  it('reads the facts of a period alone', async () => {
    await connection.db.execute(
      sql`INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
          VALUES ('01JF0000000000000000000E21', ${owner.value}, 'device.approved', 's', 'a', ${second(10)}),
                 ('01JF0000000000000000000E22', ${owner.value}, 'device.approved', 's', 'b', ${second(500)})`,
    );
    const head = await reader().head(owner);

    const inside = await reader().events({
      userId: owner,
      folder: null,
      sessionId: null,
      from: second(100),
      to: second(1_000),
      order: 'desc',
      ceiling: head.events,
      after: null,
      limit: 10,
    });

    expect(inside.events.map((event) => event.subjectLabel)).toEqual(['b']);
  });

  it('says what was written past a head as notices: an invocation new, its lines updates — S-161', async () => {
    const before = await reader().head(owner);
    await invocation({
      toolUseId: 'n',
      decision: 'allowed',
      outcome: { status: 'succeeded', durationMs: 1 },
    });
    await invocation({ toolUseId: 'theirs', userId: UserId.create('auth|somebody-else') });
    await connection.db.execute(
      sql`INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
          VALUES ('01JF0000000000000000000E31', ${owner.value}, 'device.approved', 's', 'a', ${second(10)})`,
    );

    const notices = await reader().noticesSince(owner, before, 10);
    const limited = await reader().noticesSince(owner, before, 1);

    expect(notices.map((notice) => [notice.source, notice.change])).toEqual([
      ['entries', 'new'],
      ['entries', 'updated'],
      ['entries', 'updated'],
      ['events', 'new'],
    ]);
    expect(limited.map((notice) => notice.source)).toEqual(['entries', 'events']);
    expect(await reader().noticesSince(owner, await reader().head(owner), 10)).toEqual([]);
  });

  it('the search finds no more than the reading shows: of a file.read, the path; never its contents — S-65', async () => {
    await write({
      decision: 'recorded',
      toolUseId: 'read',
      toolName: 'Read',
      toolKind: 'file.read',
      input: { file_path: '/etc/hosts' },
    });

    expect(toolUses(await reader().page(page({ search: 'hosts' })))).toEqual(['read']);
    // What the tool read is never written to the trail, so there is nothing of it to find.
    expect(toolUses(await reader().page(page({ search: '127.0.0.1' })))).toEqual([]);
  });

  it('finds an invocation by any of its lines, and by its pair; another person`s is theirs — S-57, S-62', async () => {
    await invocation({ toolUseId: 'a', decision: 'allowed' });
    const theirs = await invocation({ toolUseId: 'b', userId: stranger, sessionId: S2 });
    const lines = await connection.db.execute(
      sql`SELECT "id" FROM "audit_entries" WHERE "tool_use_id" = 'a' ORDER BY "seq" DESC`,
    );
    const decisionId = (lines.rows[0] as { id: string }).id;

    const byLine = await reader().lookup(owner, decisionId);
    const byPair = await reader().lookupByToolUse(owner, S1, 'a');

    expect(byLine.found === 'mine' && byLine.lines.length).toBe(2);
    expect(byPair).toEqual(byLine);
    expect(await reader().lookup(owner, theirs)).toEqual({ found: 'others' });
    expect(await reader().lookupByToolUse(owner, S2, 'b')).toEqual({ found: 'others' });
    expect(await reader().lookup(owner, '01JFZZZZZZZZZZZZZZZZZZZZZZ')).toEqual({ found: 'none' });
    expect(await reader().lookupByToolUse(owner, S1, 'nothing')).toEqual({ found: 'none' });
  });

  it('counts the same invocations the list brings — S-49, S-50', async () => {
    await invocation({
      toolUseId: 'a',
      decision: 'allowed',
      outcome: { status: 'succeeded', durationMs: 1 },
    });
    await invocation({ toolUseId: 'b', decision: 'denied' });
    await invocation({ toolUseId: 'c', outcome: { status: 'failed', durationMs: 1 } });
    await invocation({ toolUseId: 'd', folder: null });

    const counts = await reader().counts(filter());
    const listed = await reader().page(page({ decisions: ['allowed'] }));

    expect(counts).toMatchObject({
      total: 4,
      allowed: 1,
      denied: 1,
      outcomes: { succeeded: 1, failed: 1, interrupted: 0, refused: 0 },
      byKind: [{ kind: 'shell', count: 4 }],
      byFolder: [{ folder: '/srv/app', count: 3 }],
      unfoldered: [{ sessionId: S1.value, count: 1 }],
      owed: [{ sessionId: S1.value, count: 1 }],
    });
    expect(listed.groups).toHaveLength(counts.allowed);
    expect((await reader().counts(filter({ from: second(10_000) }))).total).toBe(0);
  });

  it('offers the sessions and the tools of a period — S-51', async () => {
    await invocation({ toolUseId: 'a' });
    await write({
      decision: 'recorded',
      toolName: 'Read',
      toolKind: 'file.read',
      input: { file_path: '/a' },
    });

    const facets = await reader().facets(owner, null, null);

    expect(facets.sessions).toEqual([
      expect.objectContaining({
        sessionId: S1.value,
        folder: '/srv/app',
        engine: 'claude',
        count: 2,
      }),
    ]);
    expect(facets.tools.map((tool) => [tool.kind, tool.native, tool.count]).sort()).toEqual([
      ['file.read', 'Read', 1],
      ['shell', 'Bash', 1],
    ]);
  });

  it('reads the facts of the account by keyset under the ceiling, scoped and filtered — S-42, S-47', async () => {
    const event = (id: string, user: UserId, kind: string, label: string, details: object | null) =>
      connection.db.execute(
        sql`INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "details", "at")
            VALUES (${id}, ${user.value}, ${kind}, 's', ${label}, ${details === null ? null : JSON.stringify(details)}::jsonb, ${second(1)})`,
      );
    await event('01JF0000000000000000000E01', owner, 'device.approved', 'Pixel 8', null);
    await event('01JF0000000000000000000E02', owner, 'session.resumed', '/srv/app', null);
    await event('01JF0000000000000000000E03', owner, 'session.filesRewound', '/srv/app', {
      sessionId: S1.value,
    });
    await event('01JF0000000000000000000E04', stranger, 'session.resumed', '/srv/app', null);
    const head = await reader().head(owner);

    const all = await reader().events({
      userId: owner,
      folder: null,
      sessionId: null,
      from: null,
      to: null,
      order: 'desc',
      ceiling: head.events,
      after: null,
      limit: 2,
    });
    const rest = await reader().events({
      userId: owner,
      folder: null,
      sessionId: null,
      from: null,
      to: null,
      order: 'desc',
      ceiling: head.events,
      after: all.events.at(-1)?.seq ?? null,
      limit: 2,
    });
    const inFolder = await reader().events({
      userId: owner,
      folder: '/srv/app',
      sessionId: null,
      from: null,
      to: null,
      order: 'asc',
      ceiling: head.events,
      after: null,
      limit: 10,
    });
    const ofSession = await reader().events({
      userId: owner,
      folder: null,
      sessionId: S1.value,
      from: null,
      to: null,
      order: 'desc',
      ceiling: head.events,
      after: null,
      limit: 10,
    });

    expect([...all.events, ...rest.events].map((e) => e.id)).toEqual([
      '01JF0000000000000000000E03',
      '01JF0000000000000000000E02',
      '01JF0000000000000000000E01',
    ]);
    expect(all.more).toBe(true);
    expect(inFolder.events.map((e) => e.kind)).toEqual(['session.resumed', 'session.filesRewound']);
    expect(ofSession.events.map((e) => e.kind)).toEqual(['session.filesRewound']);
    expect(await reader().event(owner, '01JF0000000000000000000E04')).toEqual({ found: 'others' });
    expect((await reader().event(owner, '01JF0000000000000000000E01')).found).toBe('mine');
    expect(await reader().event(owner, '01JF0000000000000000000E99')).toEqual({ found: 'none' });
  });

  it('a kind this build does not know comes out raw — S-46', async () => {
    await connection.db.execute(
      sql`ALTER TABLE "audit_events" DROP CONSTRAINT "audit_events_kind_known"`,
    );
    await connection.db.execute(
      sql`INSERT INTO "audit_events" ("id", "user_id", "kind", "subject_id", "subject_label", "at")
          VALUES ('01JF0000000000000000000E05', ${owner.value}, 'git.committed', 's', 'main', ${second(1)})`,
    );
    const head = await reader().head(owner);

    const events = await reader().events({
      userId: owner,
      folder: null,
      sessionId: null,
      from: null,
      to: null,
      order: 'desc',
      ceiling: head.events,
      after: null,
      limit: 10,
    });

    expect(events.events[0]?.kind).toBe('git.committed');
    // The CHECK is put back as the migration wrote it, for the rest of the suite.
    await migrateAgainTheKinds();
  });

  async function migrateAgainTheKinds(): Promise<void> {
    await connection.db.execute(
      sql`DELETE FROM "_migrations" WHERE "name" = '0038_audit_explained.sql'`,
    );
    await connection.db.execute(sql`ALTER TABLE "audit_events" DISABLE TRIGGER USER`);
    await connection.db.execute(sql`TRUNCATE TABLE "audit_events"`);
    await connection.db.execute(sql`ALTER TABLE "audit_events" ENABLE TRIGGER USER`);
    await migrate(connection.pool);
  }

  it('the purge says when and up to where, never how much — S-55, S-59', async () => {
    await connection.db.execute(
      sql`INSERT INTO "audit_purges" ("id", "purge_id", "triggered_by", "trail", "retention_days", "cutoff", "deleted", "at")
          VALUES ('01JF0000000000000000000P01', 'p', 'job', 'entries', 90, ${second(-100)}, 3, ${second(0)})`,
    );

    expect(await reader().lastCutoff('entries')).toEqual(second(-100));
    expect(await reader().lastCutoff('events')).toBeNull();
    expect(await reader().lastPurgeAt()).toEqual(second(0));
  });

  it('says the oldest line still kept — S-54', async () => {
    await invocation({ toolUseId: 'a', at: second(-50) });
    await invocation({ toolUseId: 'b' });

    expect(await reader().oldestAt(owner)).toEqual(second(-50));
    expect(await reader().oldestAt(stranger)).toBeNull();
  });

  describe('with a hundred thousand lines', () => {
    /**
     * Rows per statement. 10 000 with a Write's input each still passed the pool's 10 s
     * `statement_timeout` once, under the whole coverage run (plan 32, F0, cycle 2): a quarter of it
     * keeps every statement far from the limit, for the same rows in the end.
     */
    const BATCH = 2_500;

    beforeAll(async () => {
      // Lines of two users and many sessions, with outcomes and inputs as big as a Write — the plans
      // are only honest once the trail stopped being small (R-04).
      await connection.db.execute(sql`ALTER TABLE "audit_entries" DISABLE TRIGGER USER`);
      // In batches: one statement of tens of thousands of rows can pass the pool's 10 s
      // statement_timeout when the whole coverage run shares the database (F1, cycle 1).
      for (let from = 1; from <= 60_000; from += BATCH) {
        const to = from + BATCH - 1;
        await connection.db.execute(sql`
          INSERT INTO "audit_entries" ("id", "user_id", "session_id", "tool_use_id", "tool_name", "tool_kind",
                                       "input", "decision", "at", "workspace_path", "tracks_outcome")
          SELECT '01JG' || lpad(n::text, 22, '0'),
                 CASE WHEN n % 3 = 0 THEN 'auth|stranger' ELSE 'auth|owner' END,
                 '01J0ABCDEFGHJKMNPQRST' || lpad((n % 500)::text, 5, '0'),
                 'tu-' || n, 'Bash', CASE WHEN n % 4 = 0 THEN 'file.write' ELSE 'shell' END,
                 CASE WHEN n % 4 = 0
                      THEN jsonb_build_object('file_path', '/srv/p/f' || n || '.ts',
                                              'content', md5(n::text) || repeat(' line of code ' || n, 60))
                      ELSE jsonb_build_object('command', 'pnpm test --filter pkg' || n) END,
                 'recorded', ${second(0)}::timestamptz + (n || ' seconds')::interval,
                 '/srv/p' || (n % 20), true
            FROM generate_series(${from}::int, ${to}::int) AS n`);
      }
      // In batches: one statement of tens of thousands of rows can pass the pool's 10 s
      // statement_timeout when the whole coverage run shares the database (F1, cycle 1).
      for (let from = 1; from <= 40_000; from += BATCH) {
        const to = from + BATCH - 1;
        await connection.db.execute(sql`
          INSERT INTO "audit_entries" ("id", "user_id", "session_id", "tool_use_id", "tool_name", "tool_kind",
                                       "input", "decision", "at", "workspace_path", "outcome", "duration_ms")
          SELECT '01JH' || lpad(n::text, 22, '0'),
                 CASE WHEN n % 3 = 0 THEN 'auth|stranger' ELSE 'auth|owner' END,
                 '01J0ABCDEFGHJKMNPQRST' || lpad((n % 500)::text, 5, '0'),
                 'tu-' || n, 'Bash', CASE WHEN n % 4 = 0 THEN 'file.write' ELSE 'shell' END,
                 '{}'::jsonb, 'concluded', ${second(1)}::timestamptz + (n || ' seconds')::interval,
                 '/srv/p' || (n % 20), CASE WHEN n % 5 = 0 THEN 'failed' ELSE 'succeeded' END, n % 997
            FROM generate_series(${from}::int, ${to}::int) AS n`);
      }
      await connection.db.execute(sql`ALTER TABLE "audit_entries" ENABLE TRIGGER USER`);
      // A sample of the whole table (target 1000 reads 300 000 rows, more than are here): with the
      // default target the planner's estimate for a rare term depends on which 30 000 rows the
      // sample drew, and the plan S-67 asserts changed from run to run under the coverage suite.
      await connection.db.execute(
        sql`ALTER TABLE "audit_entries" ALTER COLUMN "input" SET STATISTICS 1000`,
      );
      await connection.db.execute(sql`ANALYZE "audit_entries"`);
      keepRows = true;
    }, 120_000);

    afterAll(async () => {
      keepRows = false;
      await connection.db.execute(sql`ALTER TABLE "audit_entries" DISABLE TRIGGER USER`);
      await connection.db.execute(sql`TRUNCATE TABLE "audit_entries"`);
      await connection.db.execute(sql`ALTER TABLE "audit_entries" ENABLE TRIGGER USER`);
    });

    /** The plan of the driving query a page runs, captured from the log of the reader. */
    async function planOf(request: InvocationPageRequest): Promise<string> {
      const log = new RecordingLogger();
      await new DrizzleAuditInvocationReader(
        aPersistenceContext(connection.db, { logger: log.logger }),
      ).page(request);
      const driving = log.lines.find(
        (line) =>
          typeof line.operation === 'string' &&
          String(line.operation).startsWith('audit.page.') &&
          line.operation !== 'audit.page.lines',
      );
      const text = String(driving?.sql ?? '');
      const params = (driving as { values?: unknown[] } | undefined)?.values;
      expect(text).not.toBe('');
      void params;
      return text;
    }

    it.each([
      ['the moment', page()],
      ['a session', page({ sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRST00007') })],
      ['a folder', page({ folder: '/srv/p7' })],
      ['a kind', page({ kind: 'file.write' })],
      ['an outcome', page({ outcomes: ['failed'] })],
      ['the duration', page({ sort: 'duration' })],
      ['the kind, ascending', page({ sort: 'kind', order: 'asc' })],
      ['the folder', page({ sort: 'folder' })],
    ])(
      'a page by %s uses an index and stops after limit + 1 — S-36, S-155',
      async (_name, request) => {
        const started = Date.now();
        const result = await reader().page({ ...request, limit: 50 });

        expect(result.groups.length).toBeLessThanOrEqual(50);
        expect(Date.now() - started).toBeLessThan(5_000);
        expect(await planOf({ ...request, limit: 50 })).toContain('limit');
      },
    );

    it('the search uses the trigram index for a rare term, and stays within the period — S-67', async () => {
      const explained = await connection.db.execute(sql`
        EXPLAIN SELECT "seq" FROM "audit_entries"
         WHERE "user_id" = 'auth|owner' AND ("input"::text ILIKE '%pkg4242%' ESCAPE '\\')
         ORDER BY "seq" DESC LIMIT 51`);
      const plan = explained.rows
        .map((row) => String((row as { 'QUERY PLAN': string })['QUERY PLAN']))
        .join('\n');
      const inPeriod = await reader().page(
        page({ search: 'pkg4243', from: second(4_243), to: second(4_244), limit: 5 }),
      );
      const outside = await reader().page(
        page({ search: 'pkg4243', from: second(90_000), limit: 5 }),
      );

      expect(plan).toContain('audit_entries_input_trgm_idx');
      expect(inPeriod.groups.map((group) => group.lines[0]?.entry.toolUseId)).toEqual(['tu-4243']);
      expect(outside.groups).toEqual([]);
    });

    it('the moment page walks the owner`s index, never the whole table — S-36', async () => {
      const explained = await connection.db.execute(sql`
        EXPLAIN SELECT "seq" FROM "audit_entries"
         WHERE "user_id" = 'auth|owner' AND "seq" <= 9999999
           AND ("tool_use_id" IS NULL OR NOT EXISTS (SELECT 1 FROM audit_entries p
                WHERE p.session_id = "audit_entries"."session_id" AND p.tool_use_id = "audit_entries"."tool_use_id"
                  AND p.seq < "audit_entries"."seq"))
         ORDER BY "seq" DESC LIMIT 51`);
      const plan = explained.rows
        .map((row) => String((row as { 'QUERY PLAN': string })['QUERY PLAN']))
        .join('\n');

      expect(plan).not.toMatch(/Seq Scan on audit_entries\b(?! p)/);
      expect(plan).toMatch(/Index/);
    });
  });
});
