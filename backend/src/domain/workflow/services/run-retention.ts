import type { RunStatus } from '../value-objects/run-status.value-object';
import type { RunRetention } from '../value-objects/workflow-definition.value-object';

/** What `runs.keep` is when the workflow does not say, and for the runs of a loose version (§7.5, D-10). */
export const DEFAULT_RUNS_KEEP: RunRetention = { kind: 'count', count: 50 };

/** How long before a run leaves by days the screen warns (D-09). */
export const RETENTION_NOTICE_DAYS = 7;

const DAY_MS = 86_400_000;

/** The states a run that ran here can leave in — never one in course (S-48). */
const SETTLED: readonly RunStatus[] = ['succeeded', 'failed', 'stopped'];

/** A run, as the retention weighs it. */
export interface RetainedRun {
  readonly id: string;
  readonly origin: 'native' | 'imported';
  readonly status: RunStatus;
  readonly createdAt: Date;
  readonly finishedAt: Date | null;
}

/**
 * Whether [run] may leave: a native run only once it ended — never queued, running, waiting, paused or
 * interrupted (which a person may still continue); an imported run always, as it never runs (D-30).
 */
export function mayLeave(run: RetainedRun): boolean {
  return run.origin === 'imported' || SETTLED.includes(run.status);
}

/** Newest first — the order a count keeps by. */
function newestFirst(runs: readonly RetainedRun[]): RetainedRun[] {
  return [...runs].sort(
    (a, b) => b.createdAt.getTime() - a.createdAt.getTime() || (a.id < b.id ? 1 : -1),
  );
}

/** When [run] ended, or was created — what its age counts from. */
function agedFrom(run: RetainedRun): Date {
  return run.finishedAt ?? run.createdAt;
}

/**
 * The runs of one group — the natives of a workflow, its imported ones, or the imported ones of a
 * loose version of a user — that [keep] removes at [now] (S-46…S-50). By count, those past the newest
 * [count] that may leave: one in course stays, and none leaves in its place (S-48). By days, those
 * that ended more than [days] ago and may leave.
 */
export function leaving(
  runs: readonly RetainedRun[],
  keep: RunRetention,
  now: Date,
): readonly RetainedRun[] {
  if (keep.kind === 'count') {
    return newestFirst(runs).slice(keep.count).filter(mayLeave);
  }
  const cutoff = now.getTime() - keep.days * DAY_MS;
  return runs.filter((run) => mayLeave(run) && agedFrom(run).getTime() < cutoff);
}

/** What a screen is told of a run about to leave (D-09). */
export type RetentionNotice =
  | { readonly leavesAt: Date; readonly leavesWithNextRun: false }
  | { readonly leavesAt: null; readonly leavesWithNextRun: true };

/**
 * When [run], of [group], leaves by [keep] — said only when it is soon (S-52): by days, within
 * {@link RETENTION_NOTICE_DAYS} of leaving; by count, when it is the oldest a next run of a native
 * group already at its ceiling would remove. `null` otherwise, or for a run that never leaves.
 */
export function retentionNotice(
  run: RetainedRun,
  group: readonly RetainedRun[],
  keep: RunRetention,
  now: Date,
): RetentionNotice | null {
  if (!mayLeave(run)) {
    return null;
  }
  if (keep.kind === 'days') {
    const leavesAt = new Date(agedFrom(run).getTime() + keep.days * DAY_MS);
    return leavesAt.getTime() - now.getTime() <= RETENTION_NOTICE_DAYS * DAY_MS
      ? { leavesAt, leavesWithNextRun: false }
      : null;
  }
  if (run.origin !== 'native') {
    return null;
  }
  const next = newestFirst(group).slice(keep.count - 1);
  return next.find(mayLeave)?.id === run.id ? { leavesAt: null, leavesWithNextRun: true } : null;
}
