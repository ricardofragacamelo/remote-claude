import { describe, expect, it } from 'vitest';

import { QueryAuditSummaryUseCase } from '@application/audit';
import type { AuditTrailReader, ConversationTitleLookup } from '@application/audit';
import { ToolClassifiers } from '@application/engine';
import { classifyTool } from '@adapter/outbound/engines/claude/tool-classifier';
import { AuditTrailForbiddenError } from '@domain/audit';
import type { ConversationRef } from '@domain/engine';
import { FakeInvocationReader, FakeLive, OWNER, SESSION } from './audit-reading.fakes';

const classifiers = new ToolClassifiers([{ engine: 'claude', classify: classifyTool }], 'claude');

const trail = (others = false): AuditTrailReader => ({
  ownershipOf: () => Promise.resolve(others ? 'others' : 'mine'),
  page: () => Promise.reject(new Error('not read here')),
  usageOf: () => Promise.resolve(new Map()),
  decided: () => Promise.resolve([]),
});

const filter = {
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
};

const titles = (asked: string[] = []): ConversationTitleLookup => ({
  titleOf: (ref: ConversationRef) => {
    asked.push(ref.key);
    return Promise.resolve(ref.id === 'c-1' ? 'refactor the parser' : null);
  },
});

/** The summary and the facets of a period — plan 14, B-12. */
describe('QueryAuditSummaryUseCase', () => {
  it('counts by decision and outcome, and what is running now — S-49, S-50', async () => {
    const reader = new FakeInvocationReader();
    reader.countsAnswer = {
      total: 10,
      allowed: 3,
      denied: 2,
      outcomes: { succeeded: 4, failed: 1, interrupted: 1, refused: 0 },
      byKind: [{ kind: 'shell', count: 10 }],
      byFolder: [{ folder: '/srv/app', count: 7 }],
      unfoldered: [{ sessionId: 'old-1', count: 3 }],
      owed: [
        { sessionId: 'live-1', count: 2 },
        { sessionId: 'dead-1', count: 1 },
      ],
    };
    reader.origins.set('old-1', { folder: '/srv/app', engine: 'claude', conversationId: 'c' });
    const live = new FakeLive();
    live.live.add('live-1');

    const summary = await new QueryAuditSummaryUseCase(
      reader,
      trail(),
      classifiers,
      live,
      titles(),
    ).summary(filter);

    expect(summary).toMatchObject({
      total: 10,
      byDecision: { notAsked: 5, allowed: 3, denied: 2 },
      byOutcome: { succeeded: 4, failed: 1, interrupted: 1, refused: 0, none: 4 },
      running: 2,
      byFolder: [{ folder: '/srv/app', count: 10 }],
      oldestAvailable: new Date('2026-09-06T00:00:00.000Z'),
      lastPurgeAt: new Date('2026-12-01T00:00:00.000Z'),
    });
    expect(summary).not.toHaveProperty('purged');
  });

  it('a period with nothing is zeros, never an error — S-50', async () => {
    const summary = await new QueryAuditSummaryUseCase(
      new FakeInvocationReader(),
      trail(),
      classifiers,
      new FakeLive(),
      titles(),
    ).summary(filter);

    expect(summary.total).toBe(0);
    expect(summary.byOutcome.none).toBe(0);
    expect(summary.byFolder).toEqual([]);
  });

  it('a folder reaches older lines by their sessions; somebody else`s session is FORBIDDEN', async () => {
    const reader = new FakeInvocationReader();
    reader.folderSessions = ['s-1'];
    const use = new QueryAuditSummaryUseCase(
      reader,
      trail(),
      classifiers,
      new FakeLive(),
      titles(),
    );

    await use.summary({ ...filter, folder: '/srv/app' });
    expect(reader.countFilters[0]?.folderSessions).toEqual(['s-1']);

    await expect(
      new QueryAuditSummaryUseCase(
        reader,
        trail(true),
        classifiers,
        new FakeLive(),
        titles(),
      ).summary({
        ...filter,
        sessionId: SESSION,
      }),
    ).rejects.toBeInstanceOf(AuditTrailForbiddenError);
  });

  it('offers the sessions with folder, title and dates, and the tools by kind — S-51', async () => {
    const reader = new FakeInvocationReader();
    const at = new Date('2026-12-05T10:00:00.000Z');
    reader.facetsAnswer = {
      sessions: [
        {
          sessionId: 's-1',
          folder: '/srv/app',
          engine: 'claude',
          conversationId: 'c-1',
          firstAt: at,
          lastAt: at,
          count: 4,
        },
        {
          sessionId: 's-2',
          folder: null,
          engine: null,
          conversationId: null,
          firstAt: at,
          lastAt: at,
          count: 1,
        },
        {
          sessionId: 's-3',
          folder: '/srv/app',
          engine: 'claude',
          conversationId: 'c-1',
          firstAt: at,
          lastAt: at,
          count: 2,
        },
      ],
      tools: [
        { kind: 'shell', native: 'Bash', engine: 'claude', count: 1 },
        { kind: 'shell', native: 'BashOutput', engine: 'claude', count: 4 },
        { kind: 'file.read', native: 'Read', engine: 'claude', count: 2 },
      ],
    };
    reader.origins.set('s-2', { folder: '/srv/old', engine: 'claude', conversationId: 'c-2' });
    const asked: string[] = [];

    const facets = await new QueryAuditSummaryUseCase(
      reader,
      trail(),
      classifiers,
      new FakeLive(),
      titles(asked),
    ).facets(OWNER, null, null);

    expect(facets.sessions.map((s) => [s.folder, s.title])).toEqual([
      ['/srv/app', 'refactor the parser'],
      ['/srv/old', null],
      ['/srv/app', 'refactor the parser'],
    ]);
    // One read per conversation, however many sessions share it (S-53).
    expect(asked).toEqual(['claude:c-1', 'claude:c-2']);
    expect(facets.kinds.map((kind) => [kind.kind, kind.count])).toEqual([
      ['shell', 5],
      ['file.read', 2],
    ]);
    expect(facets.kinds[0]?.tools.map((tool) => tool.native)).toEqual(['BashOutput', 'Bash']);
    expect(facets.kinds[0]?.tools[0]?.label.messageKey).toEqual(expect.any(String));
    expect(facets.folders).toEqual([
      { folder: '/srv/app', count: 6 },
      { folder: '/srv/old', count: 1 },
    ]);
  });

  it('a session the trail cannot place keeps no folder, no conversation and no title', async () => {
    const reader = new FakeInvocationReader();
    const at = new Date('2026-12-05T10:00:00.000Z');
    reader.facetsAnswer = {
      sessions: [
        {
          sessionId: 's-9',
          folder: null,
          engine: null,
          conversationId: null,
          firstAt: at,
          lastAt: at,
          count: 1,
        },
      ],
      tools: [],
    };
    reader.countsAnswer = {
      ...reader.countsAnswer,
      total: 1,
      unfoldered: [{ sessionId: 's-9', count: 1 }],
    };
    const use = new QueryAuditSummaryUseCase(
      reader,
      trail(),
      classifiers,
      new FakeLive(),
      titles(),
    );

    const facets = await use.facets(OWNER, null, null);
    const summary = await use.summary(filter);

    expect(facets.sessions[0]).toMatchObject({ folder: null, conversation: null, title: null });
    expect(facets.folders).toEqual([{ folder: null, count: 1 }]);
    expect(summary.byFolder).toEqual([{ folder: null, count: 1 }]);
  });
});
