import type { AppError } from '@/shared/api/errors';

/** How long the server keeps a person from a second test mail — one every thirty seconds (D-30). */
export const TEST_MAIL_INTERVAL_SECONDS = 30;

/**
 * How one test mail ended (plan 37, B-15, S-94): taken by the server, refused for the time being
 * (`429`, with how long to wait), or refused with the backend's own words — no address (`409`), no
 * mail server or one that did not take it (`503`), anything else.
 */
export type TestMailOutcome =
  | { readonly kind: 'sent' }
  | { readonly kind: 'rateLimited'; readonly retryAfterSeconds: number }
  | { readonly kind: 'refused'; readonly error: AppError };

/**
 * The outcome a refusal of `POST /mail/test` is — by its `code`, never its status
 * (docs/architecture/web/01-architecture.md#fluxo-de-erro).
 */
export function testMailFailureOf(error: AppError): TestMailOutcome {
  if (error.code !== 'RATE_LIMITED') {
    return { kind: 'refused', error };
  }
  const seconds = error.params['retryAfterSeconds'];
  return {
    kind: 'rateLimited',
    retryAfterSeconds:
      typeof seconds === 'number' && seconds > 0 ? Math.ceil(seconds) : TEST_MAIL_INTERVAL_SECONDS,
  };
}

/**
 * How many seconds until the server takes the next test after [outcome]: a mail taken spent the
 * slot, a `429` says how long itself, any other refusal spent nothing.
 */
export function waitAfter(outcome: TestMailOutcome): number {
  switch (outcome.kind) {
    case 'sent':
      return TEST_MAIL_INTERVAL_SECONDS;
    case 'rateLimited':
      return outcome.retryAfterSeconds;
    case 'refused':
      return 0;
  }
}
