import { healthReasonText } from './health-reason.value-object';
import type { HealthReason } from './health-reason.value-object';

/** Where one item of the health report stands (plan 18, B-24). */
export const HEALTH_STATUSES = ['ok', 'warn', 'fail', 'timeout', 'skipped', 'unknown'] as const;
export type HealthStatus = (typeof HEALTH_STATUSES)[number];

/** What the whole report says: the worst of its items. */
export type HealthVerdict = 'ok' | 'warn' | 'fail';

/** Where the screen groups an item — `engine` is one group per engine (D-21). */
export const HEALTH_CATEGORIES = [
  'server',
  'database',
  'access',
  'mobile',
  'resources',
  'engine',
] as const;
export type HealthCategory = (typeof HEALTH_CATEGORIES)[number];

/** A value an item's sentence interpolates — never an object: the client prints it as it came. */
export type HealthParam = string | number | boolean;
export type HealthParams = Readonly<Record<string, HealthParam>>;
export type HealthDetails = Readonly<Record<string, unknown>>;

/** What one viewer adds to an item, beyond what everybody sees. */
export interface HealthAddendum {
  readonly params?: HealthParams;
  readonly details?: HealthDetails;
}

/**
 * What one check found, before anybody looks at it (plan 18, B-24, D-09).
 *
 * The parts that reveal the machine travel apart from the rest: `operator` is what only whoever
 * operates the installation is shown, and `owned` what each user is shown of their own (the roots
 * that are theirs, their own sessions) — keyed by the user's subject. The view of one viewer is
 * {@link viewOfOutcome}; nothing else decides it.
 */
export interface HealthOutcome {
  readonly status: HealthStatus;
  readonly reason?: HealthReason;
  /** What the item says when it has no reason, or a sentence of its own over the reason's. */
  readonly messageKey?: string;
  /** What to do, when the reason's own does not say it (an engine's, from its extension). */
  readonly fixKey?: string;
  readonly params?: HealthParams;
  readonly details?: HealthDetails;
  readonly operator?: HealthAddendum;
  readonly owned?: ReadonlyMap<string, HealthAddendum>;
}

/** Who is looking at the report. */
export interface HealthViewer {
  readonly subject: string;
  readonly operator: boolean;
}

/** One item as a viewer receives it. */
export interface HealthItemView {
  readonly status: HealthStatus;
  readonly reason?: HealthReason;
  readonly messageKey: string;
  readonly fixKey?: string;
  readonly params: HealthParams;
  readonly details?: HealthDetails;
}

/**
 * The worst of the statuses (S-86): any `fail` or `timeout` is `fail`, any `warn` is `warn`, and
 * `skipped` and `unknown` lower nothing — a check that could not say is not a check that failed.
 */
export function aggregateHealth(statuses: Iterable<HealthStatus>): HealthVerdict {
  let verdict: HealthVerdict = 'ok';

  for (const status of statuses) {
    if (status === 'fail' || status === 'timeout') {
      return 'fail';
    }
    if (status === 'warn') {
      verdict = 'warn';
    }
  }

  return verdict;
}

/** Whether an item asks for attention — what the screen lists first. */
export function isProblem(status: HealthStatus): boolean {
  return status === 'warn' || status === 'fail' || status === 'timeout';
}

/** The keys of what an item says, from its reason when it has one. */
function textOf(
  outcome: HealthOutcome,
  fallback: string,
): Pick<HealthItemView, 'messageKey' | 'fixKey'> {
  const reasonText = outcome.reason === undefined ? undefined : healthReasonText(outcome.reason);
  const messageKey = outcome.messageKey ?? reasonText?.messageKey ?? fallback;
  const fixKey = outcome.fixKey ?? reasonText?.fixKey;

  return fixKey === undefined ? { messageKey } : { messageKey, fixKey };
}

/** Two layers of a record, the second over the first; `undefined` when neither has anything. */
function layered<T extends object>(
  ...layers: readonly (T | undefined)[]
): Readonly<Record<string, unknown>> | undefined {
  const present = layers.filter((layer): layer is T => layer !== undefined);
  return present.length === 0 ? undefined : Object.assign({}, ...present);
}

/**
 * What `viewer` is shown of `outcome` (D-09): everybody the status, the explanation and what to do;
 * the operator what reveals the machine; each user what is their own. Filtered here, in the backend —
 * never a screen hiding what it received (S-108).
 *
 * @param fallback the key of what the item says when the check named none
 */
export function viewOfOutcome(
  outcome: HealthOutcome,
  viewer: HealthViewer,
  fallback: string,
): HealthItemView {
  const own = outcome.owned?.get(viewer.subject);
  const privileged = viewer.operator ? outcome.operator : undefined;
  const params = (layered(outcome.params, own?.params, privileged?.params) ?? {}) as HealthParams;
  const details = layered(outcome.details, own?.details, privileged?.details);

  return {
    status: outcome.status,
    ...(outcome.reason === undefined ? {} : { reason: outcome.reason }),
    ...textOf(outcome, fallback),
    params,
    ...(details === undefined ? {} : { details }),
  };
}
