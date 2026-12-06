import { describe, expect, it } from 'vitest';

import { RecordToolOutcomeUseCase } from '@application/audit';
import type { AuditRepository } from '@application/audit';
import type { ToolOutcomeReport } from '@application/session';
import type { AuditEntry } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { AuditToolOutcomeRecorder } from '@adapter/outbound/session/audit-tool-outcome.recorder';
import {
  PendingInvocations,
  REMEMBERED_INVOCATIONS,
} from '@adapter/outbound/session/pending-invocations';
import { aRegistry, aSession, SESSION_ID } from '../../../../support/builders/session.builder';
import { claudeTool } from '../../../../support/builders/tool.builder';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { SequentialIds } from '../../../../support/fakes/sequential-ids';

const sessionId = SessionId.create(SESSION_ID);
const link = {
  workspacePath: '/srv/old',
  engine: 'claude',
  conversationId: 'c-9',
  promptId: 'p-9',
};

class Trail implements AuditRepository {
  readonly entries: AuditEntry[] = [];
  failing = false;

  append(entry: AuditEntry): Promise<number | null> {
    if (this.failing) {
      return Promise.reject(new Error('the trail is down'));
    }
    this.entries.push(entry);
    return Promise.resolve(this.entries.length);
  }
}

const report = (overrides: Partial<ToolOutcomeReport> = {}): ToolOutcomeReport => ({
  sessionId,
  toolUseId: 'toolu_1',
  toolName: 'Bash',
  tool: claudeTool('Bash', { command: 'pnpm test' }),
  promptId: 'p1',
  status: 'failed',
  durationMs: 12,
  exitCode: 3,
  at: new Date('2026-12-05T10:00:00.000Z'),
  ...overrides,
});

function setUp(sessions = [aSession()]) {
  const trail = new Trail();
  const pending = new PendingInvocations();
  const log = new RecordingLogger();
  const { registry } = aRegistry(sessions);
  const recorder = new AuditToolOutcomeRecorder(
    new RecordToolOutcomeUseCase(trail, new SequentialIds()),
    registry,
    pending,
    log.logger,
  );
  return { trail, pending, log, recorder };
}

/** The outcome, joined to the trail — plan 14, B-08. */
describe('AuditToolOutcomeRecorder', () => {
  it('writes the concluded line for the session`s owner, with its folder and conversation — S-06, S-21', async () => {
    const { trail, recorder, log } = setUp();

    await recorder.record(report());

    expect(trail.entries[0]).toMatchObject({
      decision: 'concluded',
      toolUseId: 'toolu_1',
      outcome: { status: 'failed', durationMs: 12, exitCode: 3 },
      link: expect.objectContaining({ promptId: 'p1' }),
    });
    expect(trail.entries[0]?.link.workspacePath).not.toBeNull();
    expect(log.lines.some((line) => line.msg === 'tool outcome recorded')).toBe(true);
  });

  it('a session already closed still writes it for the owner its recorded line had — S-18', async () => {
    const { trail, recorder, pending } = setUp([]);
    pending.remember(sessionId, 'toolu_1', { userId: UserId.create('auth|owner'), link });

    await recorder.record(report());

    expect(trail.entries[0]?.userId.value).toBe('auth|owner');
    expect(trail.entries[0]?.link).toEqual(link);
  });

  it('nobody to attribute it to is said, not guessed', async () => {
    const { trail, recorder } = setUp([]);

    await recorder.record(report());

    expect(trail.entries[0]?.userId.value).toBe('unknown');
  });

  it('a failed write is an error line, never a rejection — S-11', async () => {
    const { trail, recorder, log } = setUp();
    trail.failing = true;

    await expect(recorder.record(report())).resolves.toBeUndefined();
    expect(log.lines.find((line) => line.level === 'error')).toMatchObject({
      op: 'audit.outcome',
      toolUseId: 'toolu_1',
    });
  });

  it('never logs the output of the tool — only the fact — S-10', async () => {
    const { recorder, log } = setUp();

    await recorder.record(report());

    expect(Object.keys(log.lines.at(-1) ?? {})).not.toContain('error');
  });
});

describe('PendingInvocations', () => {
  it('takes an invocation once', () => {
    const pending = new PendingInvocations();
    pending.remember(sessionId, 'a', { userId: UserId.create('u'), link });

    expect(pending.take(sessionId, 'a')).not.toBeNull();
    expect(pending.take(sessionId, 'a')).toBeNull();
  });

  it('forgets the oldest past its ceiling', () => {
    const pending = new PendingInvocations();
    for (let index = 0; index <= REMEMBERED_INVOCATIONS; index += 1) {
      pending.remember(sessionId, `tu-${String(index)}`, { userId: UserId.create('u'), link });
    }

    expect(pending.take(sessionId, 'tu-0')).toBeNull();
    expect(pending.take(sessionId, `tu-${String(REMEMBERED_INVOCATIONS)}`)).not.toBeNull();
  });
});
