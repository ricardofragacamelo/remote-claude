import type { TurnAdmission } from '@application/session';
import type { AdmitTurnUseCase } from '@application/usage';
import type { UserId } from '@domain/auth';
import { UsageBudgetExceededError } from '@domain/usage';
import type { WorkspacePath } from '@domain/workspace';
import type { Logger } from '@shared/logging/logger';

/**
 * The admission `session` asks, answered by the budgets of `usage` (plan 16, B-26, D-20). A refusal
 * is a `warn` with the budget — never the text of the prompt — and a database that could not weigh
 * a blocking budget is an `error`; both reach the caller as the domain error they are.
 */
export class SessionAdmissionAdapter implements TurnAdmission {
  constructor(
    private readonly admission: AdmitTurnUseCase,
    private readonly logger: Logger,
  ) {}

  async admit(userId: UserId, workspace: WorkspacePath): Promise<void> {
    try {
      await this.admission.admit(userId.value, workspace.value);
    } catch (error) {
      if (error instanceof UsageBudgetExceededError) {
        this.logger.warn(
          {
            op: 'usage.admit',
            layer: 'adapter',
            budgetId: error.facts.budgetId,
            period: error.facts.period,
          },
          'a new turn was refused by a blocking budget',
        );
      } else {
        this.logger.error(
          { op: 'usage.admit', layer: 'adapter', err: error },
          'a blocking budget could not be weighed; the turn is refused',
        );
      }
      throw error;
    }
  }
}
