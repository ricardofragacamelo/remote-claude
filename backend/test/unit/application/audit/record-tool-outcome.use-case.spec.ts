import { describe, expect, it } from 'vitest';

import { RecordToolOutcomeUseCase } from '@application/audit';
import type { AuditRepository } from '@application/audit';
import type { AuditEntry } from '@domain/audit';
import { NO_LINK } from '@domain/audit';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { SequentialIds } from '../../../support/fakes/sequential-ids';

const command = {
  userId: UserId.create('auth|owner'),
  sessionId: SessionId.create('01J0ABCDEFGHJKMNPQRSTVWXYZ'),
  toolUseId: 'tu-1',
  toolName: 'Bash',
  toolKind: 'shell' as const,
  outcome: { status: 'succeeded' as const, durationMs: 65, exitCode: null },
  link: NO_LINK,
  at: new Date('2026-12-05T10:00:00.000Z'),
};

/** The outcome line — plan 14, B-08. */
describe('RecordToolOutcomeUseCase', () => {
  it('writes a concluded line with no input and no verdict — S-06', async () => {
    const written: AuditEntry[] = [];
    const repository: AuditRepository = {
      append: (entry) => {
        written.push(entry);
        return Promise.resolve(42);
      },
    };

    const result = await new RecordToolOutcomeUseCase(repository, new SequentialIds()).execute(
      command,
    );

    expect(result).toEqual({ written: true, seq: 42 });
    expect(written[0]?.decision).toBe('concluded');
    expect(written[0]?.input.value).toEqual({});
    expect(written[0]?.outcome).toEqual(command.outcome);
  });

  it('never throws when the write fails: it says why — S-11', async () => {
    const cause = new Error('the database is down');
    const result = await new RecordToolOutcomeUseCase(
      { append: () => Promise.reject(cause) },
      new SequentialIds(),
    ).execute(command);

    expect(result).toEqual({ written: false, cause });
  });
});
