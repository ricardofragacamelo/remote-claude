import type { Clock } from '@domain/shared';
import { leaving, retentionNotice } from '@domain/workflow';
import type { RetainedRun, RetentionNotice, RunRetention } from '@domain/workflow';

/**
 * The runs one `runs.keep` weighs together (D-10): the natives of a workflow, its imported ones, or
 * the imported ones of a loose version of a user — with the keep that applies to them.
 */
export interface RetentionGroup {
  readonly keep: RunRetention;
  readonly runs: readonly RetainedRun[];
}

/** Where the retention reads the runs and removes them (B-11). */
export interface RunRetentionStore {
  /** Every group of runs, each with its keep resolved. */
  groups(): Promise<readonly RetentionGroup[]>;
  /** The group [runId] belongs to — `null` when there is no such run. */
  groupOf(runId: string): Promise<RetentionGroup | null>;
  /**
   * [runId] removed in one transaction — the run, its timeline, its decisions, its remediations, its
   * logs, and its loose version once no run uses it (S-46, S-51). `false` when it was gone already.
   */
  remove(runId: string): Promise<boolean>;
}

/** What one pass of the retention did — what the log says. */
export interface RetentionPass {
  /** The runs removed. */
  readonly removed: readonly string[];
  /** The runs that could not be — each undone alone (S-53). */
  readonly failed: readonly { readonly runId: string; readonly error: unknown }[];
}

/**
 * The retention of runs (plan 33, B-11; proposal §7.5): each group past its `runs.keep` loses its
 * oldest that may leave — never one in course (S-48) —, one transaction per run: a failure undoes that
 * run only, is logged, and the pass goes on (S-53). A second pass right after removes nothing (S-55).
 * It also tells a screen when a run is about to leave (S-52).
 */
export class RunRetentionSweep {
  constructor(
    private readonly store: RunRetentionStore,
    private readonly clock: Clock,
  ) {}

  async sweep(): Promise<RetentionPass> {
    const now = this.clock.now();
    const removed: string[] = [];
    const failed: { runId: string; error: unknown }[] = [];
    for (const group of await this.store.groups()) {
      for (const run of leaving(group.runs, group.keep, now)) {
        try {
          if (await this.store.remove(run.id)) {
            removed.push(run.id);
          }
        } catch (error) {
          failed.push({ runId: run.id, error });
        }
      }
    }
    return { removed, failed };
  }

  /** When [runId] leaves, if soon (D-09) — what `GET /workflow-runs/:id` says as `retention`. */
  async noticeOf(runId: string): Promise<RetentionNotice | null> {
    const group = await this.store.groupOf(runId);
    const run = group?.runs.find((candidate) => candidate.id === runId);
    return group === null || run === undefined
      ? null
      : retentionNotice(run, group.runs, group.keep, this.clock.now());
  }
}
