import { describe, expect, it } from 'vitest';

import { AuditEntry, assembleInvocation } from '@domain/audit';
import type { AuditEntryDraft, InvocationLine } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';

const at = (second: number): Date => new Date(Date.UTC(2026, 11, 5, 10, 0, second));
let next = 0;

function line(
  seq: number,
  overrides: Partial<AuditEntryDraft> & Pick<AuditEntryDraft, 'decision'>,
): InvocationLine {
  next += 1;
  const concluded = overrides.decision === 'concluded';
  return {
    seq,
    traceId: `t-${String(seq)}`,
    entry: AuditEntry.record({
      id: `01JF00000000000000000000${String(next).padStart(2, '0')}`,
      userId: UserId.create('auth|owner'),
      sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
      toolUseId: 'tu-1',
      toolName: 'Bash',
      input: concluded ? {} : { command: 'pnpm test' },
      origin: { deviceId: null, ip: null },
      at: at(seq),
      ...overrides,
    }),
  };
}

const recorded = (seq: number, tracksOutcome = true): InvocationLine =>
  line(seq, {
    decision: 'recorded',
    tracksOutcome,
    link: { workspacePath: '/srv/app', engine: 'claude', conversationId: 'c-1', promptId: 'p-1' },
  });
const allowed = (seq: number): InvocationLine => line(seq, { decision: 'allowed' });
const denied = (seq: number): InvocationLine => line(seq, { decision: 'denied' });
const concluded = (seq: number, status: 'succeeded' | 'failed' = 'succeeded'): InvocationLine =>
  line(seq, { decision: 'concluded', outcome: { status, durationMs: 1200, exitCode: null } });

const idle = { live: false, awaiting: false };

/** The invocation as one unit — plan 14, B-10, D-05. */
describe('assembleInvocation', () => {
  it('recorded → allowed → concluded is one invocation, its story in that order — S-27', () => {
    const invocation = assembleInvocation([recorded(1), allowed(2), concluded(3)], idle);

    expect(invocation.steps.map((step) => step.entry.decision)).toEqual([
      'recorded',
      'allowed',
      'concluded',
    ]);
    expect(invocation.decisionState).toBe('allowed');
    expect(invocation.outcomeState).toBe('succeeded');
    expect(invocation.partial).toBe(false);
    expect(invocation.anchor.seq).toBe(1);
  });

  it('tells the story in its order when the outcome landed before the decision — S-13', () => {
    const invocation = assembleInvocation([concluded(3), recorded(1), allowed(5)], idle);

    expect(invocation.steps.map((step) => step.seq)).toEqual([1, 5, 3]);
  });

  it('nobody was asked: the decision is "not asked" — S-28', () => {
    expect(assembleInvocation([recorded(1), concluded(2)], idle).decisionState).toBe('notAsked');
  });

  it('a question open now is "awaiting", and the tool has not run — S-33', () => {
    const invocation = assembleInvocation([recorded(1)], { live: true, awaiting: true });

    expect(invocation.decisionState).toBe('awaiting');
    expect(invocation.outcomeState).toBe('pending');
  });

  it('without an outcome: running with the session alive, did not finish with it gone — S-32', () => {
    expect(assembleInvocation([recorded(1)], { live: true, awaiting: false }).outcomeState).toBe(
      'running',
    );
    expect(assembleInvocation([recorded(1)], idle).outcomeState).toBe('notConcluded');
  });

  it('a line written before outcomes existed is "not recorded" — S-31', () => {
    expect(assembleInvocation([recorded(1, false)], idle).outcomeState).toBe('notRecorded');
  });

  it('denied, it never ran — D-16', () => {
    const invocation = assembleInvocation([recorded(1), denied(2)], idle);

    expect(invocation.decisionState).toBe('denied');
    expect(invocation.outcomeState).toBe('notRun');
  });

  it('the retention took the recorded line: anchored on what stayed, and partial — S-30', () => {
    const invocation = assembleInvocation([concluded(9, 'failed'), allowed(4)], idle);

    expect(invocation.anchor.seq).toBe(4);
    expect(invocation.partial).toBe(true);
    expect(invocation.outcomeState).toBe('failed');
  });

  it('a line without a tool use id is an invocation of its own, never partial — S-29', () => {
    const alone = line(1, { decision: 'allowed', toolUseId: null });

    expect(assembleInvocation([alone], idle).partial).toBe(false);
  });

  it('takes the link from whichever line has it', () => {
    const invocation = assembleInvocation([allowed(2), recorded(1)], idle);

    expect(invocation.link).toEqual({
      workspacePath: '/srv/app',
      engine: 'claude',
      conversationId: 'c-1',
      promptId: 'p-1',
    });
  });

  it('refuses an invocation without any line', () => {
    expect(() => assembleInvocation([], idle)).toThrow(/at least one line/);
  });
});
