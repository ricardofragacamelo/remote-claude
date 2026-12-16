import { parseDuration } from './duration.value-object';
import type { WorkflowIssue } from './workflow-issue.value-object';

/** What a second execution of a workflow does while one runs (proposal §8.4; plan 32, D-17). */
export const CONCURRENCY_MODES = ['skip', 'queue', 'parallel'] as const;

export type ConcurrencyMode = (typeof CONCURRENCY_MODES)[number];

/**
 * The ceilings of the installation (proposal §6.9; plan 32, D-22): what no workflow may ask past,
 * an imported one included. `timeoutMs` and `maxCostUsd` are `null` when the installation sets none.
 */
export interface WorkflowCeilings {
  readonly maxDepth: number;
  readonly maxRunsPerHour: number;
  readonly timeoutMs: number | null;
  readonly maxCostUsd: number | null;
  readonly maxSessions: number;
  readonly maxVisits: number;
  readonly maxParallel: number;
  readonly maxIterations: number;
  /**
   * How long a session of a run holds a question, a plan or a permission before it parks
   * (`RC_WORKFLOW_HOLD_FOR_MS`, plan 34, D-27); a step's `holdFor` goes up to
   * {@link HOLD_FOR_FACTOR} times it.
   */
  readonly holdForMs: number;
}

/** How many times the installation's `holdFor` a step may ask for (D-27, S-142). */
export const HOLD_FOR_FACTOR = 6;

/**
 * The limits a run of a workflow keeps to — its own, or the defaults (S-40). Time and cost have no
 * default: a text that says neither has neither (plan 32, D-84).
 */
export interface WorkflowLimits {
  readonly maxDepth: number;
  readonly maxRunsPerHour: number;
  /** `null` is no limit. */
  readonly timeoutMs: number | null;
  /** US$; a template reads it from the inputs when the run starts (§9.8). `null` is no limit. */
  readonly maxCostUsd: number | string | null;
  readonly maxSessions: number;
  readonly concurrency: ConcurrencyMode;
  readonly maxParallel: number;
  readonly maxIterations: number;
}

/** The defaults of §6.9 of the proposal, with `maxParallel` of D-17. */
export const DEFAULT_LIMITS: WorkflowLimits = {
  maxDepth: 3,
  maxRunsPerHour: 10,
  timeoutMs: null,
  maxCostUsd: null,
  maxSessions: 10,
  concurrency: 'skip',
  maxParallel: 3,
  maxIterations: 10,
};

/** How many times a step runs in one execution when it does not say (§6.5). */
export const DEFAULT_MAX_VISITS = 1;

/** The numeric limits checked against their ceiling, by name. */
const BOUNDED = [
  'maxDepth',
  'maxRunsPerHour',
  'maxSessions',
  'maxParallel',
  'maxIterations',
] as const satisfies readonly (keyof WorkflowCeilings & keyof WorkflowLimits)[];

function aboveCeiling(field: string, ceiling: number): WorkflowIssue {
  return {
    path: ['limits', field],
    messageKey: 'workflow.error.aboveCeiling',
    params: { field, ceiling },
  };
}

type Given = Readonly<Record<string, unknown>>;

/** The numeric limits the text wrote, and an error for each one above its ceiling. */
function bounded(given: Given, ceilings: WorkflowCeilings, issues: WorkflowIssue[]) {
  const numbers: Partial<Record<(typeof BOUNDED)[number], number>> = {};
  for (const field of BOUNDED) {
    const value = given[field];
    if (typeof value === 'number') {
      numbers[field] = value;
      if (value > ceilings[field]) {
        issues.push(aboveCeiling(field, ceilings[field]));
      }
    }
  }
  return numbers;
}

/** The timeout of the run: the one written, when it is a duration under the ceiling, or none. */
function timeoutOf(
  given: Given,
  ceilings: WorkflowCeilings,
  issues: WorkflowIssue[],
): number | null {
  if (typeof given['timeout'] !== 'string') {
    return DEFAULT_LIMITS.timeoutMs;
  }
  const parsed = parseDuration(given['timeout']);
  if (parsed === null) {
    issues.push({
      path: ['limits', 'timeout'],
      messageKey: 'workflow.error.durationInvalid',
      params: {},
    });
    return DEFAULT_LIMITS.timeoutMs;
  }
  if (ceilings.timeoutMs !== null && parsed > ceilings.timeoutMs) {
    issues.push(aboveCeiling('timeout', ceilings.timeoutMs));
  }
  return parsed;
}

/** The cost ceiling: a number, a template that reads one, or none — never above the installation's. */
function costOf(
  given: Given,
  ceilings: WorkflowCeilings,
  issues: WorkflowIssue[],
): number | string | null {
  const cost = given['maxCostUsd'];
  if (typeof cost === 'number' && ceilings.maxCostUsd !== null && cost > ceilings.maxCostUsd) {
    issues.push(aboveCeiling('maxCostUsd', ceilings.maxCostUsd));
  }
  return typeof cost === 'number' || typeof cost === 'string' ? cost : DEFAULT_LIMITS.maxCostUsd;
}

/** The concurrency written — `maxParallel` only goes with `parallel` (S-253). */
function concurrencyOf(given: Given, issues: WorkflowIssue[]): ConcurrencyMode {
  const concurrency = given['concurrency'];
  if (given['maxParallel'] !== undefined && concurrency !== 'parallel') {
    issues.push({
      path: ['limits', 'maxParallel'],
      messageKey: 'workflow.error.maxParallelWithoutParallel',
      params: {},
    });
  }
  return (CONCURRENCY_MODES as readonly unknown[]).includes(concurrency)
    ? (concurrency as ConcurrencyMode)
    : DEFAULT_LIMITS.concurrency;
}

/**
 * The limits of a workflow from what its text says, with the defaults where it says nothing — and an
 * error for each one above the installation's ceiling, which wins whatever the text asks (S-41).
 */
export function resolveLimits(
  raw: Given | undefined,
  ceilings: WorkflowCeilings,
): { readonly limits: WorkflowLimits; readonly issues: readonly WorkflowIssue[] } {
  const given = raw ?? {};
  const issues: WorkflowIssue[] = [];
  const limits: WorkflowLimits = {
    ...DEFAULT_LIMITS,
    ...bounded(given, ceilings, issues),
    timeoutMs: timeoutOf(given, ceilings, issues),
    maxCostUsd: costOf(given, ceilings, issues),
    concurrency: concurrencyOf(given, issues),
  };
  return { limits, issues };
}

/** What an import of workflows reads at most (plan 32, D-30) — past any of these, it reads nothing. */
export interface WorkflowImportLimits {
  /** The largest `.yaml`, in bytes. */
  readonly fileBytes: number;
  /** The most entries of a `.zip`. */
  readonly entries: number;
  /** The largest `.zip`, compressed. */
  readonly zipBytes: number;
  /** The most a `.zip` expands to — counted as it is read. */
  readonly unzippedBytes: number;
  /** The most YAML aliases one document expands. */
  readonly aliases: number;
}

/** The ceilings of D-30, as the installation ships them. */
export const DEFAULT_IMPORT_LIMITS: WorkflowImportLimits = {
  fileBytes: 262_144,
  entries: 100,
  zipBytes: 2_097_152,
  unzippedBytes: 8_388_608,
  aliases: 1_000,
};

/**
 * How many batches one list may have (plan 34, B-06, S-23): of a `foreach`, of a list input, of the
 * list a planner proposes. The format says the same of a list written in the YAML.
 */
export const WORKFLOW_MAX_ITEMS = 50;
