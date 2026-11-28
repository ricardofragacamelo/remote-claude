import type { AppError } from '@/shared/api/errors';

/** How long the server keeps a device from a second test — one every thirty seconds (plan 17, D-06). */
export const TEST_PUSH_INTERVAL_SECONDS = 30;

/** Why the server would not reach the phone, as `409 DEVICE_NOT_REACHABLE` says in `params.reason`. */
export type NotReachableReason = 'notApproved' | 'noPushToken' | 'tokenRejected' | 'appTooOld';

const NOT_REACHABLE_REASONS: readonly NotReachableReason[] = [
  'notApproved',
  'noPushToken',
  'tokenRejected',
  'appTooOld',
];

/**
 * How one test notification ended (plan 17, B-21, S-98) — each case with its own cause and its own
 * next step on screen. `error` is anything else, said as it came.
 */
export type TestPushOutcome =
  | { readonly kind: 'delivered' }
  | { readonly kind: 'notReachable'; readonly reason: NotReachableReason | 'unknown' }
  | { readonly kind: 'providerFailed' }
  | { readonly kind: 'notConfigured' }
  | { readonly kind: 'rateLimited'; readonly retryAfterSeconds: number }
  | { readonly kind: 'error'; readonly error: AppError };

/** The seconds a refusal asks to wait — `params.retryAfterSeconds`, the body's copy of `Retry-After`. */
function retryAfterOf(error: AppError): number {
  const seconds = error.params['retryAfterSeconds'];

  return typeof seconds === 'number' && seconds > 0
    ? Math.ceil(seconds)
    : TEST_PUSH_INTERVAL_SECONDS;
}

/** The reason a `409` gave, when it is one this screen knows how to explain. */
function reasonOf(error: AppError): NotReachableReason | 'unknown' {
  const reason = error.params['reason'];

  return NOT_REACHABLE_REASONS.find((known) => known === reason) ?? 'unknown';
}

/**
 * The outcome a refusal of `POST /devices/:id/test-push` is — by its `code`, never its status
 * (docs/architecture/web/01-architecture.md#fluxo-de-erro).
 */
export function testPushFailureOf(error: AppError): TestPushOutcome {
  switch (error.code) {
    case 'DEVICE_NOT_REACHABLE':
      return { kind: 'notReachable', reason: reasonOf(error) };
    case 'PUSH_PROVIDER_FAILED':
      return { kind: 'providerFailed' };
    case 'SERVICE_UNAVAILABLE':
      return { kind: 'notConfigured' };
    case 'RATE_LIMITED':
      return { kind: 'rateLimited', retryAfterSeconds: retryAfterOf(error) };
    default:
      return { kind: 'error', error };
  }
}

/**
 * How long, in seconds, until the server takes the next test of this device after `outcome`: a
 * delivery and a provider failure both spent the slot; a `429` says how long itself; a refusal before
 * the send (`409`, `503`) spent nothing.
 */
export function cooldownOf(outcome: TestPushOutcome): number {
  switch (outcome.kind) {
    case 'delivered':
    case 'providerFailed':
      return TEST_PUSH_INTERVAL_SECONDS;
    case 'rateLimited':
      return outcome.retryAfterSeconds;
    default:
      return 0;
  }
}

/** The cause and the next step of an outcome, as literal keys — so the orphan check sees each one. */
export interface OutcomeKeys {
  readonly cause: string;
  readonly next: string;
}

const NOT_REACHABLE_KEYS: Readonly<Record<NotReachableReason | 'unknown', OutcomeKeys>> = {
  notApproved: { cause: 'devices.test.notApprovedCause', next: 'devices.test.notApprovedNext' },
  noPushToken: { cause: 'devices.test.noPushTokenCause', next: 'devices.test.noPushTokenNext' },
  tokenRejected: {
    cause: 'devices.test.tokenRejectedCause',
    next: 'devices.test.tokenRejectedNext',
  },
  appTooOld: { cause: 'devices.test.appTooOldCause', next: 'devices.test.appTooOldNext' },
  unknown: { cause: 'devices.error.notReachable', next: 'devices.test.unknownNext' },
};

/** What to say of an outcome — `null` for an `error`, which is said by its own `messageKey`. */
export function outcomeKeys(outcome: TestPushOutcome): OutcomeKeys | null {
  switch (outcome.kind) {
    case 'delivered':
      return { cause: 'devices.test.deliveredCause', next: 'devices.test.deliveredNext' };
    case 'notReachable':
      return NOT_REACHABLE_KEYS[outcome.reason];
    case 'providerFailed':
      return { cause: 'devices.error.pushProviderFailed', next: 'devices.test.providerFailedNext' };
    case 'notConfigured':
      return { cause: 'devices.error.pushNotConfigured', next: 'devices.test.notConfiguredNext' };
    case 'rateLimited':
      return { cause: 'devices.test.rateLimitedCause', next: 'devices.test.rateLimitedNext' };
    case 'error':
      return null;
  }
}
