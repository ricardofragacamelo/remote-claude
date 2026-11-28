import type { UserId } from '@domain/auth';

/**
 * Who operates this installation (plan 18, B-12, D-02): the `sub`s of `RC_OPERATOR_SUBS`, read once
 * at boot from the validated configuration.
 *
 * **Empty is the default, and nobody** — it fails closed. The decision reads the caller's `sub` and
 * nothing else: a `roles`, `groups` or `permissions` claim of the identity provider never makes
 * anybody an operator (S-09), and no request grants it. A change to the list takes effect on the next
 * restart, never in execution (S-11).
 */
export class ConfiguredOperators {
  private readonly subjects: ReadonlySet<string>;

  constructor(subjects: readonly string[]) {
    this.subjects = new Set(subjects);
  }

  /** The list is not empty. */
  get configured(): boolean {
    return this.subjects.size > 0;
  }

  isOperator(userId: UserId): boolean {
    return this.subjects.has(userId.value);
  }
}
