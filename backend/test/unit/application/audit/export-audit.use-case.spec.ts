import { describe, expect, it } from 'vitest';

import { AUDIT_EXPORT_LIMIT, ExportAuditUseCase } from '@application/audit';
import { ToolClassifiers } from '@application/engine';
import { classifyTool } from '@adapter/outbound/engines/claude/tool-classifier';
import {
  AuditExportTooLargeError,
  AuditExportUnrecordedError,
  AuditTrailForbiddenError,
} from '@domain/audit';
import type { AuditEventDraft } from '@domain/audit';
import { SessionId } from '@domain/session';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { SequentialIds } from '../../../support/fakes/sequential-ids';
import { aGroup, FakeInvocationReader, FakeLive, OWNER, SESSION } from './audit-reading.fakes';

const classifiers = new ToolClassifiers([{ engine: 'claude', classify: classifyTool }], 'claude');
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

function exporter(
  reader: FakeInvocationReader,
  options: { failing?: boolean; foreign?: boolean } = {},
) {
  const recorded: Omit<AuditEventDraft, 'id'>[] = [];
  const use = new ExportAuditUseCase({
    reader,
    trail: { ownershipOf: () => Promise.resolve(options.foreign === true ? 'others' : 'mine') },
    classifiers,
    live: new FakeLive(),
    facts: {
      execute: (command) => {
        if (options.failing === true) {
          return Promise.reject(new Error('the trail is down'));
        }
        recorded.push(command);
        return Promise.resolve('fact');
      },
    },
    ids: new SequentialIds(),
    clock: new FixedClock(new Date('2026-12-06T10:00:00.000Z')),
  });
  return { use, recorded };
}

/** The trail as a file — plan 14, B-31, ADR-026. */
describe('ExportAuditUseCase', () => {
  it('counts, records the export with its filter, then reads page after page — S-127, S-129', async () => {
    const reader = new FakeInvocationReader();
    reader.countsAnswer = { ...reader.countsAnswer, total: 2 };
    reader.pageAnswers = [
      { groups: [aGroup(10)], more: true },
      { groups: [aGroup(8)], more: false },
    ];
    const { use, recorded } = exporter(reader);

    const started = await use.start({ filter, format: 'csv', asked: { kind: 'shell' } });
    const pages: number[] = [];
    for await (const page of started.pages(() => false)) {
      pages.push(page.length);
    }

    expect(started.count).toBe(2);
    expect(recorded).toEqual([
      expect.objectContaining({
        kind: 'audit.exported',
        subjectLabel: '2 · csv',
        details: { format: 'csv', count: 2, filter: { kind: 'shell' } },
      }),
    ]);
    expect(pages).toEqual([1, 1]);
    expect(reader.pages[1]?.after).toEqual(aGroup(10).position);
  });

  it('a client gone stops the reading — S-132', async () => {
    const reader = new FakeInvocationReader();
    reader.pageAnswers = [{ groups: [aGroup(10)], more: true }];
    const { use } = exporter(reader);
    let gone = false;

    const started = await use.start({ filter, format: 'jsonl', asked: {} });
    for await (const page of started.pages(() => gone)) {
      expect(page).toHaveLength(1);
      gone = true;
    }

    expect(reader.pages).toHaveLength(1);
  });

  it('past the ceiling is refused before anything is recorded — S-128', async () => {
    const reader = new FakeInvocationReader();
    reader.countsAnswer = { ...reader.countsAnswer, total: AUDIT_EXPORT_LIMIT + 1 };
    const { use, recorded } = exporter(reader);

    await expect(use.start({ filter, format: 'csv', asked: {} })).rejects.toThrow(
      AuditExportTooLargeError,
    );
    expect(recorded).toEqual([]);
  });

  it('a trail that cannot record it exports nothing; somebody else`s session is refused — S-129, S-134', async () => {
    const reader = new FakeInvocationReader();

    await expect(
      exporter(reader, { failing: true }).use.start({ filter, format: 'csv', asked: {} }),
    ).rejects.toThrow(AuditExportUnrecordedError);
    await expect(
      exporter(reader, { foreign: true }).use.start({
        filter: { ...filter, sessionId: SessionId.create(SESSION.value) },
        format: 'csv',
        asked: {},
      }),
    ).rejects.toThrow(AuditTrailForbiddenError);
  });

  it('a folder reaches the sessions opened in it', async () => {
    const reader = new FakeInvocationReader();
    reader.folderSessions = ['s-1'];
    const { use } = exporter(reader);

    await use.start({ filter: { ...filter, folder: '/srv/app' }, format: 'csv', asked: {} });

    expect(reader.countFilters[0]?.folderSessions).toEqual(['s-1']);
  });
});
