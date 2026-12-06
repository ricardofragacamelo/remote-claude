import { describe, expect, it } from 'vitest';

import { QueryAuditTimelineUseCase } from '@application/audit';
import { invocationOf } from '@application/audit/invocation-view';
import type {
  AuditTrailReader,
  SessionTrailOwnership,
  TimelineCursor,
  TimelineRequest,
} from '@application/audit';
import { ToolClassifiers } from '@application/engine';
import { classifyTool } from '@adapter/outbound/engines/claude/tool-classifier';
import { AuditTrailForbiddenError } from '@domain/audit';
import { SessionId } from '@domain/session';
import {
  aGroup,
  aLine,
  anEvent,
  FakeInvocationReader,
  FakeLive,
  OWNER,
  SESSION,
} from './audit-reading.fakes';

const classifiers = new ToolClassifiers([{ engine: 'claude', classify: classifyTool }], 'claude');

function ownership(answer: SessionTrailOwnership): AuditTrailReader {
  return {
    ownershipOf: () => Promise.resolve(answer),
    page: () => Promise.reject(new Error('not read here')),
    usageOf: () => Promise.resolve(new Map()),
    decided: () => Promise.resolve([]),
  };
}

const request = (overrides: Partial<TimelineRequest> = {}): TimelineRequest => ({
  userId: OWNER,
  sessionId: null,
  folder: null,
  kind: null,
  tool: null,
  decisions: [],
  outcomes: [],
  search: null,
  from: null,
  to: null,
  toolUseId: null,
  ruleId: null,
  types: { invocations: true, events: true },
  sort: 'moment',
  order: 'desc',
  cursor: null,
  limit: 3,
  ...overrides,
});

function use(
  reader: FakeInvocationReader,
  owner: SessionTrailOwnership = 'mine',
  live = new FakeLive(),
) {
  return new QueryAuditTimelineUseCase(reader, ownership(owner), classifiers, live);
}

/** The timeline — plan 14, B-11, D-03. */
describe('QueryAuditTimelineUseCase', () => {
  it('interleaves invocations and facts by instant, newest first, each item with its type — S-42', async () => {
    const reader = new FakeInvocationReader();
    reader.groups = [aGroup(30), aGroup(10)];
    reader.events_ = [anEvent(7, 20), anEvent(6, 5)];

    const page = await use(reader).execute(request({ limit: 4 }));

    expect(page.items.map((item) => item.type)).toEqual([
      'invocation',
      'event',
      'invocation',
      'event',
    ]);
    expect(page.next).toBeNull();
    expect(page.head).toEqual({ entries: 500, events: 70 });
  });

  it('keeps where each trail stopped, so nothing repeats or goes missing — S-43', async () => {
    const reader = new FakeInvocationReader();
    reader.groups = [aGroup(30), aGroup(10)];
    reader.events_ = [anEvent(7, 20), anEvent(6, 5)];

    const page = await use(reader).execute(request({ limit: 2 }));

    expect(page.next).toEqual({
      sort: 'moment',
      order: 'desc',
      types: { invocations: true, events: true },
      ceiling: { entries: 500, events: 70 },
      invocations: { phase: 'keyed', key: null, seq: 30 },
      events: 7,
    });
  });

  it('reads the next page under the ceiling and after the cursor of each trail', async () => {
    const reader = new FakeInvocationReader();
    const cursor: TimelineCursor = {
      sort: 'moment',
      order: 'desc',
      types: { invocations: true, events: true },
      ceiling: { entries: 90, events: 9 },
      invocations: { phase: 'keyed', key: null, seq: 30 },
      events: 'done',
    };

    const page = await use(reader).execute(request({ cursor }));

    expect(reader.pages[0]).toMatchObject({ ceiling: 90, after: { seq: 30 } });
    expect(reader.eventPages).toEqual([]);
    expect(page.head).toEqual({ entries: 90, events: 9 });
  });

  it('a page that took no item of a trail keeps the position it had', async () => {
    const reader = new FakeInvocationReader();
    reader.events_ = [anEvent(7, 50), anEvent(6, 40)];
    reader.groups = [aGroup(10)];
    reader.eventsMore = true;
    const cursor: TimelineCursor = {
      sort: 'moment',
      order: 'desc',
      types: { invocations: true, events: true },
      ceiling: { entries: 90, events: 9 },
      invocations: { phase: 'keyed', key: null, seq: 30 },
      events: null,
    };

    const page = await use(reader).execute(request({ cursor, limit: 2 }));

    expect(page.next?.invocations).toEqual({ phase: 'keyed', key: null, seq: 30 });
    expect(page.next?.events).toBe(6);
  });

  it.each([
    ['kind', { kind: 'shell' }],
    ['tool', { tool: 'Bash' }],
    ['decision', { decisions: ['allowed' as const] }],
    ['outcome', { outcomes: ['failed' as const] }],
    ['search', { search: 'rm -rf' }],
    ['tool use', { toolUseId: 'tu-1' }],
    ['a sort that is not the moment', { sort: 'duration' as const }],
  ])('a filter by %s leaves the facts of the account out — S-44, S-158', async (_name, filter) => {
    const reader = new FakeInvocationReader();
    reader.events_ = [anEvent(7, 50)];

    const page = await use(reader).execute(request(filter));

    expect(reader.eventPages).toEqual([]);
    expect(page.items.every((item) => item.type === 'invocation')).toBe(true);
  });

  it('types=events brings the facts alone — S-44', async () => {
    const reader = new FakeInvocationReader();
    reader.groups = [aGroup(30)];
    reader.events_ = [anEvent(7, 50)];

    const page = await use(reader).execute(
      request({ types: { invocations: false, events: true } }),
    );

    expect(reader.pages).toEqual([]);
    expect(page.items.map((item) => item.type)).toEqual(['event']);
  });

  it('the oldest first, ascending — S-158', async () => {
    const reader = new FakeInvocationReader();
    reader.groups = [aGroup(10), aGroup(30)];
    reader.events_ = [anEvent(6, 5), anEvent(7, 20)];

    const page = await use(reader).execute(request({ order: 'asc', limit: 4 }));

    expect(
      page.items.map((item) => (item.type === 'event' ? `e${String(item.event.seq)}` : 'i')),
    ).toEqual(['e6', 'i', 'e7', 'i']);
  });

  it('the session of somebody else is FORBIDDEN — S-38', async () => {
    await expect(
      use(new FakeInvocationReader(), 'others').execute(request({ sessionId: SESSION })),
    ).rejects.toBeInstanceOf(AuditTrailForbiddenError);
  });

  it('a folder reaches the older lines through the sessions opened in it — S-23', async () => {
    const reader = new FakeInvocationReader();
    reader.folderSessions = ['01J0ABCDEFGHJKMNPQRSTVWXY1'];

    await use(reader).execute(request({ folder: '/srv/app' }));

    expect(reader.pages[0]?.folderSessions).toEqual(['01J0ABCDEFGHJKMNPQRSTVWXY1']);
  });

  it('places an older invocation by its session origin, and says the folder was not recorded — S-23', async () => {
    const reader = new FakeInvocationReader();
    reader.groups = [aGroup(30)];
    reader.origins.set(SESSION.value, {
      folder: '/srv/old',
      engine: 'claude',
      conversationId: 'c-9',
    });

    const page = await use(reader).execute(
      request({ types: { invocations: true, events: false } }),
    );
    const first = page.items[0];

    expect(first?.type === 'invocation' && first.invocation).toMatchObject({
      folder: '/srv/old',
      folderRecorded: false,
      tool: { kind: 'shell' },
      input: { command: 'pnpm test' },
    });
    expect(first?.type === 'invocation' && first.invocation.conversation?.id).toBe('c-9');
  });

  it('a recorded folder needs no origin', async () => {
    const reader = new FakeInvocationReader();
    reader.groups = [
      aGroup(30, [
        aLine(30, {
          decision: 'recorded',
          tracksOutcome: true,
          link: {
            workspacePath: '/srv/app',
            engine: 'claude',
            conversationId: 'c-1',
            promptId: 'p',
          },
        }),
      ]),
    ];
    const live = new FakeLive();
    live.live.add(SESSION.value);

    const page = await use(reader, 'mine', live).execute(
      request({
        types: { invocations: true, events: false },
        sessionId: SessionId.create(SESSION.value),
      }),
    );
    const first = page.items[0];

    expect(first?.type === 'invocation' && first.invocation).toMatchObject({
      folder: '/srv/app',
      folderRecorded: true,
      outcome: { state: 'running' },
      promptId: 'p',
    });
  });

  it('a file.read keeps its path and window alone, whatever else its input says — S-41', async () => {
    const reader = new FakeInvocationReader();
    reader.groups = [
      aGroup(30, [
        aLine(30, {
          decision: 'recorded',
          toolName: 'Read',
          toolKind: 'file.read',
          input: { file_path: '/srv/app/.env', offset: 1, limit: 20 },
        }),
      ]),
    ];

    const page = await use(reader).execute(
      request({ types: { invocations: true, events: false } }),
    );
    const first = page.items[0];

    expect(first?.type === 'invocation' && first.invocation.tool.kind).toBe('file.read');
    expect(first?.type === 'invocation' && Object.keys(first.invocation.input).sort()).toEqual([
      'paths',
      'window',
    ]);
  });

  it('a clock set back can invert the order of the two sources, and loses no item — S-45', async () => {
    const reader = new FakeInvocationReader();
    // The invocation was written later (seq 90) with an instant from before the fact's.
    reader.groups = [
      aGroup(90, [
        aLine(90, { decision: 'recorded', at: new Date(Date.UTC(2026, 11, 5, 9, 0, 0)) }),
      ]),
    ];
    reader.events_ = [anEvent(7, 30)];

    const page = await use(reader).execute(request({ limit: 5 }));

    expect(page.items.map((item) => item.type)).toEqual(['event', 'invocation']);
  });

  it('an invocation the retention left only its outcome of, and a line with no kind recorded', async () => {
    const reader = new FakeInvocationReader();
    reader.groups = [
      aGroup(40, [
        aLine(40, {
          decision: 'concluded',
          outcome: { status: 'failed', durationMs: 3, exitCode: 1 },
        }),
      ]),
      aGroup(30, [aLine(30, { decision: 'recorded', toolKind: null })]),
    ];

    const page = await use(reader).execute(
      request({ types: { invocations: true, events: false } }),
    );
    const kinds = page.items.map((item) =>
      item.type === 'invocation' ? item.invocation.tool.kind : null,
    );

    expect(kinds).toEqual(['shell', 'shell']);
    expect(page.items[0]?.type === 'invocation' && page.items[0].invocation.partial).toBe(true);
  });

  it('assembling no line at all is refused', () => {
    expect(() => invocationOf([], new FakeLive())).toThrow(/at least one line/);
  });
});
