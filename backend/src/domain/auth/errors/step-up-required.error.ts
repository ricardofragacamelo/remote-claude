import { DomainError } from '@domain/shared';

/**
 * An action that needs a human to have authenticated recently — an access token renewed by
 * refresh, however fresh, proves nothing about that (plan 12, D-02).
 *
 * Two entry points ask for it, with the same `code` and each with its own `messageKey`, because the
 * sentence says what the person was about to do: opening or reattaching a terminal
 * (`terminal.error.stepUpRequired`) and approving a device (`devices.error.stepUpRequired`,
 * [17 · D-12](../../../../../docs/plans/17-devices/decisions.md#d-12--reautenticar-para-aprovar)).
 * Moved here from `domain/terminal` when the second one arrived: the rule is about who the caller
 * is, which is `auth`'s.
 *
 * `401`, in the semantics of RFC 9470 (Step-Up Authentication Challenge). `maxAgeSeconds` rides in
 * `params` for the client to send the provider as `max_age`; the client must branch on {@link code}
 * and never on the HTTP status, since a WebSocket frame has no `401` interceptor and a renewal by
 * refresh must never satisfy this nor loop trying to.
 */
export class StepUpRequiredError extends DomainError {
  readonly code = 'STEP_UP_REQUIRED';
  readonly messageKey: string;

  /**
   * @param maxAgeSeconds the window, in whole seconds — what the client asks the provider for
   * @param messageKey the sentence of the entry point that refused
   */
  constructor(
    readonly maxAgeSeconds: number,
    messageKey: string,
  ) {
    super(`a credential no older than ${String(maxAgeSeconds)}s is required`, { maxAgeSeconds });
    this.messageKey = messageKey;
  }
}
