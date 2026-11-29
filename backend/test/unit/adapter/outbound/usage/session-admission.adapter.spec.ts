import { describe, expect, it, vi } from 'vitest';

import { SessionAdmissionAdapter } from '@adapter/outbound/usage/session-admission.adapter';
import type { AdmitTurnUseCase } from '@application/usage';
import { UserId } from '@domain/auth';
import { UsageAdmissionUnavailableError, UsageBudgetExceededError } from '@domain/usage';
import { WorkspacePath } from '@domain/workspace';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const SECRET_PROMPT = 'the prompt nobody may read';

function anAdapter(admit: AdmitTurnUseCase['admit']) {
  const log = new RecordingLogger();
  const admission = { admit: vi.fn(admit) };
  return {
    log,
    admission,
    adapter: new SessionAdmissionAdapter(admission as unknown as AdmitTurnUseCase, log.logger),
  };
}

const refusal = new UsageBudgetExceededError({
  budgetId: 'b1',
  scope: 'user',
  folder: null,
  period: 'day',
  unit: 'usd',
  limit: '10.00',
  spent: '10.50',
  resetsAt: new Date('2026-11-30T00:00:00.000Z'),
  retryAfterSeconds: 60,
});

/** The admission `session` asks, answered by the budgets of `usage` (plan 16, B-26, D-20). */
describe('SessionAdmissionAdapter — plan 16, B-26', () => {
  const user = UserId.create('auth|alice');
  const folder = WorkspacePath.create('/srv/app');

  it('asks the budgets of the person, for the folder, and lets the turn in', async () => {
    const { adapter, admission, log } = anAdapter(() => Promise.resolve());

    await adapter.admit(user, folder);

    expect(admission.admit).toHaveBeenCalledWith('auth|alice', '/srv/app');
    expect(log.withOp('usage.admit')).toEqual([]);
  });

  it('warns of a refusal with the budget and never the prompt, and refuses — S-101', async () => {
    const { adapter, log } = anAdapter(() => Promise.reject(refusal));

    await expect(adapter.admit(user, folder)).rejects.toBe(refusal);

    const [line] = log.withOp('usage.admit');
    expect(line).toMatchObject({ level: 'warn', budgetId: 'b1', period: 'day' });
    expect(JSON.stringify(log.lines)).not.toContain(SECRET_PROMPT);
  });

  it('logs a budget that could not be weighed at error, and refuses — S-104', async () => {
    const unavailable = new UsageAdmissionUnavailableError();
    const { adapter, log } = anAdapter(() => Promise.reject(unavailable));

    await expect(adapter.admit(user, folder)).rejects.toBe(unavailable);

    expect(log.withOp('usage.admit')).toEqual([
      expect.objectContaining({ level: 'error', layer: 'adapter' }),
    ]);
  });
});
