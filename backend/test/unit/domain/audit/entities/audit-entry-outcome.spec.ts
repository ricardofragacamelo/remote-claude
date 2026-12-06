import { describe, expect, it } from 'vitest';

import { AuditEntry, NO_LINK } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';

const base = {
  id: '01JF0000000000000000000001',
  userId: UserId.create('auth|owner'),
  sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
  toolUseId: 'tu-1',
  toolName: 'Bash',
  origin: { deviceId: null, ip: null },
  at: new Date('2026-12-05T10:00:00.000Z'),
};

const outcome = { status: 'failed' as const, durationMs: 12, exitCode: 3 };
const link = {
  workspacePath: '/srv/app',
  engine: 'claude',
  conversationId: 'c-1',
  promptId: 'p-1',
};

/** The line of an outcome, the link of every line and the marker of the recorded one — plan 14, B-07. */
describe('AuditEntry — the outcome, the link and the marker', () => {
  it('a concluded line carries its outcome, with no input and no verdict — D-01', () => {
    const entry = AuditEntry.record({ ...base, input: {}, decision: 'concluded', outcome, link });

    expect(entry.outcome).toEqual(outcome);
    expect(entry.input.value).toEqual({});
    expect(entry.verdict).toBeNull();
    expect(entry.snapshot()).toMatchObject({ outcome, link, tracksOutcome: false });
  });

  it('refuses a concluded line without an outcome, and an outcome on any other line — S-20', () => {
    expect(() => AuditEntry.record({ ...base, input: {}, decision: 'concluded' })).toThrow(
      /carries an outcome/,
    );
    expect(() =>
      AuditEntry.record({ ...base, input: { command: 'ls' }, decision: 'recorded', outcome }),
    ).toThrow(/only the concluded line/);
  });

  it('refuses a concluded line with an input or a verdict — S-20', () => {
    expect(() =>
      AuditEntry.record({ ...base, input: { command: 'ls' }, decision: 'concluded', outcome }),
    ).toThrow(/neither a verdict nor an input/);
    expect(() =>
      AuditEntry.record({
        ...base,
        input: {},
        decision: 'concluded',
        outcome,
        verdict: {
          requestId: 'r',
          auto: false,
          ruleId: null,
          scope: 'once',
          resolvedBy: null,
          resolvedFrom: null,
        },
      }),
    ).toThrow(/neither a verdict nor an input/);
  });

  it('marks only a recorded line as owing an outcome — D-05', () => {
    const recorded = AuditEntry.record({
      ...base,
      input: { command: 'ls' },
      decision: 'recorded',
      tracksOutcome: true,
    });
    const allowed = AuditEntry.record({
      ...base,
      input: { command: 'ls' },
      decision: 'allowed',
      tracksOutcome: true,
    });

    expect(recorded.tracksOutcome).toBe(true);
    expect(allowed.tracksOutcome).toBe(false);
  });

  it('a line written before the link knows nothing of where it was born — D-04', () => {
    const entry = AuditEntry.record({ ...base, input: { command: 'ls' }, decision: 'recorded' });

    expect(entry.link).toEqual(NO_LINK);
    expect(entry.outcome).toBeNull();
  });

  it('restores what it snapshotted', () => {
    const entry = AuditEntry.record({ ...base, input: {}, decision: 'concluded', outcome, link });

    expect(AuditEntry.restore(entry.snapshot()).snapshot()).toEqual(entry.snapshot());
  });
});
