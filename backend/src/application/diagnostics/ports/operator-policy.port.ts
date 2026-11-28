import type { UserId } from '@domain/auth';

/**
 * Who operates this installation (plan 18, D-02) — asked of `auth`, which reads it from the local
 * configuration at boot. Never a claim of the identity provider, never granted by a request.
 */
export interface OperatorPolicy {
  /** The list is not empty — `false`, the default, is nobody. */
  readonly configured: boolean;
  isOperator(userId: UserId): boolean;
}

/** DI token of the policy. */
export const OPERATOR_POLICY = Symbol('OperatorPolicy');
