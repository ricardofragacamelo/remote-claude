import type { Clock, IdGenerator } from '@domain/shared';
import {
  runErrorOf,
  stepPlaces,
  WorkflowItemNotFoundError,
  WorkflowItemStateConflictError,
} from '@domain/workflow';
import type { WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import type { WorkflowTrail } from './ports/run-engine.port';
import type {
  RunItemRecord,
  RunTransition,
  StoredRun,
  WorkflowRunRepository,
} from './ports/workflow-run.repository';
import { kickIfRunning, readControllable, writeControl } from './run-control-writes';
import type { ControlCaller, ControlOutcome } from './run-control-writes';
import type { WorkflowRunExecutor } from './run-executor';
import type { RunGit } from './run-git';
import type { WorkflowRunRemediations } from './run-remediations';
import { movedItem, skippedWithDependents } from './run-items';
import { nextSeq, positionOf, withHold, withVisit } from './run-scope';

/** What a control of a batch may say besides itself: repeat it with its commit taken back (S-116). */
export interface ItemControlOptions {
  readonly revertCommit?: boolean;
}

/** The controls of one batch (plan 34, B-17): `POST /workflow-runs/:id/items/:index/<control>`. */
export const ITEM_CONTROLS = ['skip', 'retry', 'takeover', 'handback'] as const;

export type ItemControl = (typeof ITEM_CONTROLS)[number];

/** Where a batch is while its steps run: skipping it asks for an abort first (S-94). */
const WORKING: ReadonlySet<string> = new Set(['running', 'verifying', 'fixing']);

/** What a control of a batch writes: a change, and the loop that goes on after it — or nothing. */
type ItemPlan =
  | {
      readonly kind: 'change';
      readonly change: RunTransition;
      readonly continueLoop?: WorkflowStep;
    }
  | { readonly kind: 'none' };

/**
 * The controls of the batches of a run (plan 34, B-17; proposal §11.2): skip one, repeat one, take
 * one over and hand it back — each idempotent (S-100), each an entry of the run and of the trail
 * (S-99). A batch with an open error is skipped or taken over by its remediation (B-16), so the error
 * is closed in the same move.
 */
export class WorkflowItemControls {
  constructor(
    private readonly runs: WorkflowRunRepository,
    private readonly executor: WorkflowRunExecutor,
    private readonly remediations: WorkflowRunRemediations,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly trail: WorkflowTrail | null = null,
    // Plan 34, B-20: what takes back the commit of a batch repeated.
    private readonly runGit: RunGit | null = null,
  ) {}

  /**
   * @throws {WorkflowRunNotFoundError} none of the caller's
   * @throws {WorkflowItemNotFoundError} no batch at [index] (S-98)
   * @throws {WorkflowItemStateConflictError} the control does not apply to the batch (S-94, S-95)
   */
  async apply(
    caller: ControlCaller,
    index: number,
    control: ItemControl,
    options: ItemControlOptions = {},
  ): Promise<ControlOutcome> {
    const open = await this.openError(caller, index, control);
    if (open !== null) {
      return this.remediations
        .apply({
          runId: caller.runId,
          userId: caller.userId,
          error: open,
          action: control === 'skip' ? 'skipItem' : 'takeOver',
          from: caller.from ?? 'web',
        })
        .then((outcome) => ({ run: outcome.run, applied: outcome.applied }));
    }
    const outcome = await this.executor.exclusive(caller.runId, () =>
      this.inLine(caller, index, control, options),
    );
    return kickIfRunning(this.executor, outcome);
  }

  /** The open error a skip or a take-over of [index] closes — its remediation applies it instead. */
  private async openError(
    caller: ControlCaller,
    index: number,
    control: ItemControl,
  ): Promise<number | null> {
    const verb = REMEDY_OF[control];
    if (verb === undefined) {
      return null;
    }
    const run = await this.runs.read(caller.runId, caller.userId);
    return run === null || run.status !== 'failed' ? null : openErrorOf(run, index, verb);
  }

  private async inLine(
    caller: ControlCaller,
    index: number,
    control: ItemControl,
    options: ItemControlOptions,
  ): Promise<ControlOutcome> {
    const loaded = await readControllable(this.runs, this.executor, caller);
    const { run, definition } = loaded;
    const item = batchAt(run, index);
    const plan = await this.planOf(run, definition, item, control, options);
    if (plan.kind === 'none') {
      return { run, applied: false };
    }
    const writer = { executor: this.executor, ids: this.ids, clock: this.clock, trail: this.trail };
    const after = await writeControl(writer, caller, loaded, `item.${control}`, plan.change, {
      item: index,
    });
    if (plan.continueLoop !== undefined) {
      await this.executor.afterItemSettled(after, definition, plan.continueLoop);
    }
    return { run: after, applied: true };
  }

  private async planOf(
    run: StoredRun,
    definition: WorkflowDefinition,
    item: RunItemRecord,
    control: ItemControl,
    options: ItemControlOptions,
  ): Promise<ItemPlan> {
    switch (control) {
      case 'skip':
        return this.skip(run, definition, item);
      case 'retry':
        return this.retry(run, item, options.revertCommit === true);
      case 'takeover':
        return this.takeover(run, item);
      case 'handback':
        return this.handback(run, definition, item);
    }
  }

  /** Skipped before it runs (S-94); one that runs asks for an abort first. */
  private skip(run: StoredRun, definition: WorkflowDefinition, item: RunItemRecord): ItemPlan {
    if (item.status === 'skipped') {
      return { kind: 'none' };
    }
    if (WORKING.has(item.status) || item.status === 'done') {
      throw new WorkflowItemStateConflictError(run.id, item.index, item.status, 'skip');
    }
    const skipped = skippedWithDependents(run, item, this.clock.now());
    if (item.status === 'pending') {
      return { kind: 'change', change: { items: skipped } };
    }
    // Blocked or failed with nothing open: it is skipped, and its loop goes on.
    return {
      kind: 'change',
      change: { status: 'running', finishedAt: null, wait: null, items: skipped },
      continueLoop: stepPlaces(definition).get(item.loop)?.step as WorkflowStep,
    };
  }

  /**
   * Again, from the start — only with the run paused or stopped (S-95); with [revert], its commit
   * taken back first (S-116).
   */
  private async retry(run: StoredRun, item: RunItemRecord, revert: boolean): Promise<ItemPlan> {
    if (run.status !== 'paused' && run.status !== 'stopped') {
      throw new WorkflowItemStateConflictError(run.id, item.index, item.status, 'retry');
    }
    if (item.status === 'pending') {
      return { kind: 'none' };
    }
    const commit = revert && this.runGit !== null ? await this.runGit.revertItem(run, item) : null;
    // Moved by hand, past the table of moves: a person asked for the batch again.
    const again: RunItemRecord = {
      ...item,
      ...(commit === null ? {} : { commit: { ...commit } }),
      status: 'pending',
      startedAt: null,
      finishedAt: null,
      handoff: null,
      verification: null,
    };
    return { kind: 'change', change: { items: [again] } };
  }

  /** A person takes the batch in course over: the run waits for it, paused (S-88). */
  private takeover(run: StoredRun, item: RunItemRecord): ItemPlan {
    if (run.position?.['takenOver'] !== undefined) {
      return { kind: 'none' };
    }
    if (run.status !== 'paused' && run.status !== 'failed') {
      throw new WorkflowItemStateConflictError(run.id, item.index, item.status, 'takeover');
    }
    const position = withHold(run.position, { kind: 'pause', by: 'person' });
    return {
      kind: 'change',
      change: {
        // A paused run stays as it is; a failed one waits for the person, paused.
        ...(run.status === 'paused' ? {} : { status: 'paused' as const }),
        position: {
          ...position,
          takenOver: { item: item.index, at: this.clock.now().toISOString() },
        },
        items: [movedItem(item, 'blocked', this.clock.now())],
      },
    };
  }

  /**
   * The person hands the batch back (S-88, S-89): its verification runs — without counting a fix —,
   * and the loop goes on when it passes; with no verification, the batch is done.
   */
  private handback(run: StoredRun, definition: WorkflowDefinition, item: RunItemRecord): ItemPlan {
    if (run.status !== 'paused' || run.position?.['takenOver'] === undefined) {
      throw new WorkflowItemStateConflictError(run.id, item.index, item.status, 'handback');
    }
    const loop = stepPlaces(definition).get(item.loop)?.step as WorkflowStep;
    const verify = [...(loop.children?.values() ?? [])].find((step) => step.action === 'verify');
    const now = this.clock.now();
    if (verify === undefined) {
      return {
        kind: 'change',
        change: { status: 'running', position: null, items: [movedItem(item, 'done', now)] },
        continueLoop: loop,
      };
    }
    return {
      kind: 'change',
      change: {
        status: 'running',
        position: positionOf(verify.name, nextSeq(run), 1, now, null, item.index),
        limits: withVisit(run, verify, item),
      },
    };
  }
}

/** The remediation a control of a batch is, when the batch has an open error. */
const REMEDY_OF: Partial<Record<ItemControl, string>> = { skip: 'skipItem', takeover: 'takeOver' };

/** The entry of the open error of batch [index] that offers [verb], by its `seq` — or `null`. */
function openErrorOf(run: StoredRun, index: number, verb: string): number | null {
  const failed = [...run.steps].reverse().find((entry) => entry.item?.index === index);
  const error = runErrorOf(failed?.error ?? null);
  return failed !== undefined && error?.open === true && error.remediations.includes(verb)
    ? failed.seq
    : null;
}

/** The batch at [index] of the latest loop entry that has one. */
function batchAt(run: StoredRun, index: number): RunItemRecord {
  const found = run.items.filter((item) => item.index === index).at(-1);
  if (found === undefined) {
    throw new WorkflowItemNotFoundError(run.id, index);
  }
  return found;
}
