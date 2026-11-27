import { DomainError } from '@domain/shared';

/**
 * Opening or reattaching a terminal needs a human to have authenticated recently — an access
 * token renewed by refresh, however fresh, proves nothing about that (plan 12, D-02).
 *
 * `401`, in the semantics of RFC 9470 (Step-Up Authentication Challenge). `maxAgeSeconds` rides in
 * `params` for the client to send the provider as `max_age`; the client must branch on {@link code}
 * and never on the HTTP status, since a WebSocket frame has no `401` interceptor and a renewal by
 * refresh must never satisfy this nor loop trying to.
 */
export class StepUpRequiredError extends DomainError {
  readonly code = 'STEP_UP_REQUIRED';
  readonly messageKey = 'terminal.error.stepUpRequired';

  constructor(readonly maxAgeSeconds: number) {
    super(`a credential no older than ${String(maxAgeSeconds)}s is required`, { maxAgeSeconds });
  }
}
