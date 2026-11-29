import type { UserId } from '@domain/auth';
import type { WorkspacePath } from '@domain/workspace';

/**
 * Whether a new turn may enter (plan 16, B-26, D-20) — asked before a prompt reaches the engine and
 * before a session is spawned; declared here, implemented outside `session` and `usage`.
 */
export interface TurnAdmission {
  /**
   * @throws {import('@domain/usage').UsageBudgetExceededError} a blocking budget is at 100 %
   * @throws {import('@domain/usage').UsageAdmissionUnavailableError} it could not be weighed, and
   *   the caller asked to be blocked
   */
  admit(userId: UserId, workspace: WorkspacePath): Promise<void>;
}

export const TURN_ADMISSION = Symbol('TurnAdmission');
