import { describe, expect, it } from 'vitest';

import { QueryAuditDetailUseCase } from '@application/audit';
import { ToolClassifiers } from '@application/engine';
import { classifyTool } from '@adapter/outbound/engines/claude/tool-classifier';
import {
  AuditEntryNotFoundError,
  AuditEntryPurgedError,
  AuditTrailForbiddenError,
} from '@domain/audit';
import {
  aLine,
  anEvent,
  FakeInvocationReader,
  FakeLive,
  OWNER,
  SESSION,
} from './audit-reading.fakes';

const classifiers = new ToolClassifiers([{ engine: 'claude', classify: classifyTool }], 'claude');
// 01ARZ3NDEK… was minted on 2016-07-30; 01JF… in late 2024.
const OLD_ID = '01ARZ3NDEKTSV4RRFFQ69G5FAV';

function use(reader: FakeInvocationReader) {
  return new QueryAuditDetailUseCase(reader, classifiers, new FakeLive(), {
    nameOf: (_user, device) => Promise.resolve(device === 'device-1' ? 'Pixel 8' : null),
  });
}

/** One invocation and one fact by their permanent addresses — plan 14, B-13, D-07. */
describe('QueryAuditDetailUseCase', () => {
  it('tells the whole story, with who answered, from which phone and address — S-56, S-154', async () => {
    const reader = new FakeInvocationReader();
    reader.lookupAnswer = {
      found: 'mine',
      lines: [
        aLine(1, { decision: 'recorded', toolUseId: 'tu', tracksOutcome: true }),
        aLine(2, {
          decision: 'allowed',
          toolUseId: 'tu',
          origin: { deviceId: null, ip: '198.51.100.7' },
          verdict: {
            requestId: 'r',
            auto: false,
            ruleId: null,
            scope: 'once',
            resolvedBy: OWNER,
            resolvedFrom: 'mobile',
            resolvedByDeviceId: 'device-1',
          },
        }),
        aLine(3, {
          decision: 'concluded',
          toolUseId: 'tu',
          outcome: { status: 'failed', durationMs: 1200, exitCode: 1 },
        }),
      ],
    };

    const detail = await use(reader).invocation(OWNER, OLD_ID);

    expect(detail.steps.map((step) => step.step)).toEqual(['recorded', 'allowed', 'concluded']);
    expect(detail.steps[1]).toMatchObject({
      answeredByYou: true,
      resolvedFrom: 'mobile',
      deviceId: 'device-1',
      deviceName: 'Pixel 8',
      ip: '198.51.100.7',
    });
    expect(detail.steps[2]?.outcome).toEqual({ status: 'failed', durationMs: 1200, exitCode: 1 });
    expect(detail.invocation.outcome).toMatchObject({ state: 'failed', exitCode: 1 });
  });

  it('somebody else`s is FORBIDDEN — S-57', async () => {
    const reader = new FakeInvocationReader();
    reader.lookupAnswer = { found: 'others' };

    await expect(use(reader).invocation(OWNER, OLD_ID)).rejects.toBeInstanceOf(
      AuditTrailForbiddenError,
    );
  });

  it('older than the last cutoff is PURGED; otherwise NOT_FOUND — S-58, S-59', async () => {
    const reader = new FakeInvocationReader();

    await expect(use(reader).invocation(OWNER, OLD_ID)).rejects.toBeInstanceOf(
      AuditEntryNotFoundError,
    );

    reader.cutoff = new Date('2020-01-01T00:00:00.000Z');
    await expect(use(reader).invocation(OWNER, OLD_ID)).rejects.toBeInstanceOf(
      AuditEntryPurgedError,
    );
    await expect(
      use(reader).invocation(OWNER, '01ZZZZZZZZZZZZZZZZZZZZZZZZ'),
    ).rejects.toBeInstanceOf(AuditEntryNotFoundError);
  });

  it('by the pair the tool card knows, the same invocation; a pair not yet written is NOT_FOUND — S-62, S-138', async () => {
    const reader = new FakeInvocationReader();
    reader.lookupAnswer = {
      found: 'mine',
      lines: [aLine(1, { decision: 'recorded', toolUseId: 'tu' })],
    };

    expect((await use(reader).invocationByToolUse(OWNER, SESSION, 'tu')).invocation.toolUseId).toBe(
      'tu',
    );

    reader.lookupAnswer = { found: 'none' };
    await expect(use(reader).invocationByToolUse(OWNER, SESSION, 'tu')).rejects.toBeInstanceOf(
      AuditEntryNotFoundError,
    );
  });

  it('places an older invocation by its origin', async () => {
    const reader = new FakeInvocationReader();
    reader.lookupAnswer = { found: 'mine', lines: [aLine(1, { decision: 'recorded' })] };
    reader.origins.set(SESSION.value, {
      folder: '/srv/old',
      engine: 'claude',
      conversationId: 'c-9',
    });

    expect((await use(reader).invocation(OWNER, OLD_ID)).invocation.folder).toBe('/srv/old');
  });

  it('a fact answers the same 403, 404 and 410 — S-61', async () => {
    const reader = new FakeInvocationReader();
    reader.eventAnswer = { found: 'mine', event: anEvent(3, 1) };
    expect((await use(reader).event(OWNER, OLD_ID)).seq).toBe(3);

    reader.eventAnswer = { found: 'others' };
    await expect(use(reader).event(OWNER, OLD_ID)).rejects.toBeInstanceOf(AuditTrailForbiddenError);

    reader.eventAnswer = { found: 'none' };
    await expect(use(reader).event(OWNER, OLD_ID)).rejects.toBeInstanceOf(AuditEntryNotFoundError);

    reader.cutoff = new Date('2020-01-01T00:00:00.000Z');
    await expect(use(reader).event(OWNER, OLD_ID)).rejects.toBeInstanceOf(AuditEntryPurgedError);
  });
});
