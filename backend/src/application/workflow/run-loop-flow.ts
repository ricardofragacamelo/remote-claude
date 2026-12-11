import {
  assertStepMove,
  evaluateCondition,
  firstChildOf,
  dependenciesOf,
  isItemSettled,
  isReady,
  nextOf,
  remainingStuck,
  runError,
} from '@domain/workflow';
import type {
  Condition,
  PatternMatcher,
  RunErrorDraft,
  StepTarget,
  WorkflowDefinition,
  WorkflowStep,
} from '@domain/workflow';
import type { LoopEntry } from './ports/workflow-action.port';
import type { RunNoticeKind } from './ports/run-engine.port';
import type {
  RunItemRecord,
  RunStepRecord,
  RunTransition,
  StoredRun,
} from './ports/workflow-run.repository';
import { currentItemOf, itemsOf, itemText, loopEntryOf, movedItem, newItem } from './run-items';
import { heldAt, holdOf, nextSeq, positionOf, scopeOf } from './run-scope';

/** What the loops need of the executor: its writes, its flow and its notices. */
export interface LoopHost {
  write(
    run: StoredRun,
    definition: WorkflowDefinition,
    reason: string,
    change: RunTransition,
  ): Promise<StoredRun | null>;
  /** Where [target] takes the run after [from] — the top-level flow when [from] is `null`. */
  follow(
    run: StoredRun,
    definition: WorkflowDefinition,
    target: StepTarget,
    steps: readonly RunStepRecord[],
    reason: string,
    from: WorkflowStep | null,
    items: readonly RunItemRecord[],
  ): Promise<boolean>;
  /** The run fails at [entry], its error open — as it is, with no loop policy applied again. */
  failRunNow(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    reason: string,
    items: readonly RunItemRecord[],
  ): Promise<boolean>;
  notify(
    run: StoredRun,
    definition: WorkflowDefinition,
    kind: RunNoticeKind,
    item?: RunItemRecord,
  ): void;
  /**
   * A batch parked earlier goes on (plan 34, B-25): its answer came while another batch ran, or the
   * run waits for it — [answer] given, the run wakes with it; absent, the run waits for the decision.
   */
  resumeParked(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    answer: Readonly<Record<string, unknown>> | null,
    steps: readonly RunStepRecord[],
    items: readonly RunItemRecord[],
  ): Promise<boolean>;
  /** The batch failed and escalates (B-18): the decision with the remediations of its error. */
  escalated(runId: string, definition: WorkflowDefinition, entry: RunStepRecord): Promise<void>;
  /** A batch that ended done, with the commit the run's git made of it (B-20). */
  committed(
    run: StoredRun,
    definition: WorkflowDefinition,
    item: RunItemRecord,
  ): Promise<RunItemRecord>;
  remediationContext(step: WorkflowStep): {
    available: readonly string[];
    allowed: readonly string[] | null;
    canResume: boolean;
  };
  now(): Date;
  matcher(): PatternMatcher;
}

/** What a batch that fails does to the rest (`onItemFailure`): a `repeat` stops. */
export function onItemFailureOf(loop: WorkflowStep): 'skip' | 'stop' | 'escalate' {
  const policy = loop.fields['onItemFailure'];
  return loop.action === 'foreach' && (policy === 'skip' || policy === 'escalate')
    ? policy
    : 'stop';
}

/** [items] with [item] in place of the one of the same loop entry and index — or added. */
export function withItem(
  items: readonly RunItemRecord[],
  item: RunItemRecord | null,
): readonly RunItemRecord[] {
  if (item === null) {
    return items;
  }
  const others = items.filter(
    (other) => other.loopSeq !== item.loopSeq || other.index !== item.index,
  );
  return [...others, item];
}

/** The batch [loopSeq] has in course, as [items] changed it. */
function latestItem(
  run: StoredRun,
  loopSeq: number,
  items: readonly RunItemRecord[],
): RunItemRecord | null {
  return currentItemOf({ items: withAll(run.items, items) }, loopSeq);
}

function withAll(
  base: readonly RunItemRecord[],
  items: readonly RunItemRecord[],
): readonly RunItemRecord[] {
  return items.reduce(withItem, base);
}

/** How many iterations a `repeat` may run: raised by a remediation, written, or the workflow's (B-07). */
export function maxIterationsOf(
  run: Pick<StoredRun, 'limits'>,
  loop: WorkflowStep,
  definition: WorkflowDefinition,
): number {
  const raised = run.limits['iterations'];
  const value =
    typeof raised === 'object' && raised !== null
      ? (raised as Record<string, unknown>)[loop.name]
      : undefined;
  if (typeof value === 'number') {
    return value;
  }
  const written = loop.fields['maxIterations'];
  return typeof written === 'number' ? written : definition.limits.maxIterations;
}

/**
 * The loops of a run (plan 34, B-06, B-07): entering a `foreach` or a `repeat`, ending a batch and
 * starting the next, finishing the loop — each one transition, guarded like every other (D-19), so
 * a run woken twice by the same fact never runs a batch twice (S-27).
 */
/**
 * What a `foreach` does next (B-25): a parked batch whose answer came goes on first, after the one
 * that ran (S-153); then the next ready one; with batches left all waiting for one parked, the run
 * waits for its decision (S-154, S-158).
 */
function nextOfForeach(
  run: StoredRun,
  entry: RunStepRecord,
  steps: readonly RunStepRecord[],
  all: readonly RunItemRecord[],
): RunItemRecord | ParkedBatch | null {
  const parked = parkedBatches(run, entry.seq, steps);
  const answered = parked.find((candidate) => candidate.answer !== null);
  const next = answered === undefined ? nextBatch(all) : answered;
  return next !== null && next !== 'blocked' ? next : (parked[0] ?? null);
}

/** Where a batch no longer holds the ones that wait for it: done, skipped or failed (D-67). */
const RESOLVED: ReadonlySet<string> = new Set(['done', 'skipped', 'failed']);

/** A batch parked waiting for a person, and the answer kept for it when one came (B-25). */
export interface ParkedBatch {
  readonly parked: RunStepRecord;
  readonly answer: Readonly<Record<string, unknown>> | null;
}

/** The batches of the loop entry [loopSeq] parked now: their step waits for its decision. */
export function parkedBatches(
  run: StoredRun,
  loopSeq: number,
  steps: readonly RunStepRecord[],
): ParkedBatch[] {
  const latest = new Map(run.steps.map((entry) => [entry.seq, entry]));
  for (const entry of steps) {
    latest.set(entry.seq, entry);
  }
  return [...latest.values()]
    .filter(
      (entry) =>
        entry.seq > loopSeq &&
        entry.status === 'waiting' &&
        entry.item !== null &&
        typeof entry.output?.['parked'] === 'object',
    )
    .map((entry) => {
      const parked = entry.output?.['parked'] as { answer?: Readonly<Record<string, unknown>> };
      return { parked: entry, answer: parked.answer ?? null };
    });
}

/**
 * The next batch of a `foreach` to run (B-25): the first still pending whose batches it waits for
 * are settled — done, skipped or failed; a dependency orders the waiting, it does not ask for
 * success (D-67). One done or skipped is not run again, and one a person asked for again (B-17)
 * runs before the rest. `blocked` when batches are left and every one waits for one in course.
 */
export function nextBatch(all: readonly RunItemRecord[]): RunItemRecord | 'blocked' | null {
  const graph = dependenciesOf(all.map((item) => item.value));
  const pending = all.filter((item) => item.status === 'pending');
  if (pending.length === 0) {
    return null;
  }
  if ('messageKey' in graph) {
    return pending[0] as RunItemRecord;
  }
  const settled = (index: number) => {
    const item = all.find((candidate) => candidate.index === index);
    return item === undefined || RESOLVED.has(item.status);
  };
  return pending.find((item) => isReady(graph, item.index, settled)) ?? 'blocked';
}

export class LoopFlow {
  constructor(private readonly host: LoopHost) {}

  /**
   * [loop] starts at [entry]: its batches written, the first one running, and the run at the first
   * step of the sub-flow. A `foreach` of nothing is done at once, without a session (S-22).
   */
  async enter(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
    entry: RunStepRecord,
    start: LoopEntry,
  ): Promise<boolean> {
    const now = this.host.now();
    const items =
      start.kind === 'foreach'
        ? start.items.map((item, index) => newItem(loop, entry.seq, index, item))
        : [this.iteration(loop, entry, this.carried(run, loop, entry))];
    const [first, ...rest] = items;
    if (first === undefined) {
      return this.finish(run, definition, loop, entry, [], [], 'loopEmpty');
    }
    return this.startItem(run, definition, loop, movedItem(first, 'running', now), [], rest);
  }

  /**
   * A batch ended — its sub-flow reached the end ([status] `done`), or failed and `skip` lets the
   * loop go on —: the next one starts, or the loop is over.
   */
  async itemEnded(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
    steps: readonly RunStepRecord[],
    items: readonly RunItemRecord[],
    status: 'done' | 'failed',
  ): Promise<boolean> {
    const entry = loopEntryOf(run, loop.name, steps);
    if (entry === null) {
      return this.host.follow(run, definition, { kind: 'end' }, steps, 'loopGone', null, items);
    }
    const now = this.host.now();
    const current = latestItem(run, entry.seq, items);
    const ended = await this.ended(run, definition, current, status);
    const changed = withItem(items, ended);
    const next = this.nextItem(run, definition, loop, entry, ended, steps, changed);
    if (next === 'limit' || next === 'noProgress') {
      return this.exceeded(run, definition, loop, entry, changed, ended, next);
    }
    if (next !== null && 'parked' in next) {
      return this.host.resumeParked(run, definition, next.parked, next.answer, steps, changed);
    }
    return next === null
      ? this.finish(run, definition, loop, entry, steps, changed, 'loopFinished')
      : this.startItem(run, definition, loop, movedItem(next, 'running', now), steps, changed);
  }

  /** The batch in course, ended — with its commit, when it passed (B-20), in the same transition. */
  private async ended(
    run: StoredRun,
    definition: WorkflowDefinition,
    current: RunItemRecord | null,
    status: 'done' | 'failed',
  ): Promise<RunItemRecord | null> {
    if (current === null || isItemSettled(current.status)) {
      return current;
    }
    const moved = movedItem(current, status, this.host.now());
    return moved.status === 'done' ? this.host.committed(run, definition, moved) : moved;
  }

  /**
   * After a batch parked with `blocks: item` (plan 34, B-25, S-153): the next batch that does not
   * wait for it starts; with none, the run waits for the decision — `false`.
   */
  async pastParked(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
  ): Promise<boolean> {
    const entry = loopEntryOf(run, loop.name, []);
    const next = entry === null ? null : nextBatch(itemsOf(run, entry.seq));
    if (next === null || next === 'blocked') {
      return false;
    }
    return this.startItem(
      run,
      definition,
      loop,
      movedItem(next, 'running', this.host.now()),
      [],
      [],
    );
  }

  /**
   * The flow of a batch failed it (`fail`), or a step of it failed the run: `skip` ends the batch
   * and goes on; `stop` and `escalate` fail the run with the batch `failed` or `blocked` (B-06) —
   * the decision of `escalate`, with its remediations, comes with B-18.
   */
  async itemFailed(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
    failure: { readonly entry: RunStepRecord } | { readonly target: StepTarget },
    steps: readonly RunStepRecord[],
    items: readonly RunItemRecord[],
    reason: string,
  ): Promise<boolean> {
    const policy = onItemFailureOf(loop);
    if (policy === 'skip') {
      const closed = 'entry' in failure ? [closeError(failure.entry)] : [];
      return this.itemEnded(run, definition, loop, [...steps, ...closed], items, 'failed');
    }
    const settled = this.failedItem(
      run,
      loop,
      steps,
      items,
      policy === 'escalate' ? 'blocked' : 'failed',
    );
    const changed = withItem(items, settled);
    const written =
      'entry' in failure
        ? await this.host.failRunNow(run, definition, failure.entry, reason, changed)
        : await this.host.follow(run, definition, failure.target, steps, reason, null, changed);
    // A batch escalated to a person failed too, as far as the person is told (S-103).
    if (settled !== null && (settled.status === 'failed' || settled.status === 'blocked')) {
      this.host.notify(run, definition, 'itemFailed', settled);
    }
    if (policy === 'escalate' && 'entry' in failure) {
      await this.host.escalated(run.id, definition, failure.entry);
    }
    return written;
  }

  /** The batch in course of [loop], moved to [status] — or as it was, when it is settled already. */
  private failedItem(
    run: StoredRun,
    loop: WorkflowStep,
    steps: readonly RunStepRecord[],
    items: readonly RunItemRecord[],
    status: 'blocked' | 'failed',
  ): RunItemRecord | null {
    const entry = loopEntryOf(run, loop.name, steps);
    const current = entry === null ? null : latestItem(run, entry.seq, items);
    return current === null || isItemSettled(current.status)
      ? current
      : movedItem(current, status, this.host.now());
  }

  /** The batch after [ended]: the next of the list, one more iteration, none — or the ceiling. */
  private nextItem(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
    entry: RunStepRecord,
    ended: RunItemRecord | null,
    steps: readonly RunStepRecord[],
    items: readonly RunItemRecord[],
  ): RunItemRecord | ParkedBatch | null | 'limit' | 'noProgress' {
    const index = (ended?.index ?? -1) + 1;
    const all = itemsOf({ items: withAll(run.items, items) }, entry.seq);
    if (loop.action === 'foreach') {
      return nextOfForeach(run, entry, steps, all);
    }
    const scope = scopeOf(run, definition, this.host.now(), steps, loop.name);
    const until = loop.fields['until'] as Condition;
    if (evaluateCondition(until, scope, this.host.matcher()).value) {
      return null;
    }
    if (stuck(all, ended)) {
      return 'noProgress';
    }
    if (index >= maxIterationsOf(run, loop, definition)) {
      return 'limit';
    }
    return this.iteration(loop, entry, index);
  }

  /** One more iteration of a `repeat`: a batch nobody named — its label is the agent's (D-07). */
  private iteration(loop: WorkflowStep, entry: RunStepRecord, index: number): RunItemRecord {
    return newItem(loop, entry.seq, index, { label: null, labelOrigin: 'agent', value: null });
  }

  /**
   * Where a `repeat` raised past its ceiling goes on from (S-30): the iterations the entry before it
   * already ran — the next one is one more, not the first again.
   */
  private carried(run: StoredRun, loop: WorkflowStep, entry: RunStepRecord): number {
    const before = run.steps.filter((other) => other.step === loop.name && other.seq < entry.seq);
    const previous = before.at(-1);
    return entry.attempt > 1 && previous !== undefined ? itemsOf(run, previous.seq).length : 0;
  }

  /** [item] starts: the run goes to the first step of the sub-flow, for it. */
  private async startItem(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
    item: RunItemRecord,
    steps: readonly RunStepRecord[],
    items: readonly RunItemRecord[],
  ): Promise<boolean> {
    const now = this.host.now();
    const first = firstChildOf(loop);
    // What a person told the next batch goes into its first step, once (B-17).
    const guidance = run.nextGuidance ?? null;
    const position = positionOf(
      first.name,
      nextSeq(run, steps),
      1,
      now,
      null,
      item.index,
      guidance,
    );
    const after = await this.host.write(run, definition, 'itemStarted', {
      steps,
      items: withItem(items, item),
      wait: null,
      ...(guidance === null ? {} : { nextGuidance: null }),
      // Between two batches is a safe point: a pause or a stop asked meanwhile takes it (§11.2).
      ...heldAt(holdOf(run), position, now),
    });
    this.noticeEnded(after, definition, items);
    return after?.status === 'running';
  }

  /** [loop] is over: its entry succeeds with what its batches came to, and the flow goes on. */
  private async finish(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
    entry: RunStepRecord,
    steps: readonly RunStepRecord[],
    items: readonly RunItemRecord[],
    reason: string,
  ): Promise<boolean> {
    const now = this.host.now();
    const all = itemsOf({ items: withAll(run.items, items) }, entry.seq);
    const count = (status: string) => all.filter((item) => item.status === status).length;
    const done: RunStepRecord = {
      ...entry,
      status: assertStepMove(entry.status, 'succeeded'),
      finishedAt: now,
      output: {
        count: all.length,
        done: count('done'),
        skipped: count('skipped'),
        failed: count('failed'),
        iterations: all.length,
        results: all.map((item) => ({
          index: item.index,
          label: itemText(item),
          status: item.status,
          summary: item.handoff?.summary ?? null,
          remaining: item.handoff?.remaining ?? null,
        })),
      },
    };
    const written = [...steps, done];
    const scope = scopeOf(run, definition, now, written, loop.name);
    const { target } = nextOf(loop, scope, this.host.matcher());
    const moved = await this.host.follow(run, definition, target, written, reason, loop, items);
    this.noticeEnded(run, definition, items);
    return moved;
  }

  /** A `repeat` used its iterations up with work left (S-30): `limitExceeded`, open, at the loop. */
  private exceeded(
    run: StoredRun,
    definition: WorkflowDefinition,
    loop: WorkflowStep,
    entry: RunStepRecord,
    items: readonly RunItemRecord[],
    ended: RunItemRecord | null,
    why: 'limit' | 'noProgress',
  ): Promise<boolean> {
    // Out of iterations (S-30), or iterations that leave as much as before (S-71).
    const draft: RunErrorDraft =
      why === 'limit'
        ? {
            kind: 'limitExceeded',
            params: { limit: 'maxIterations', max: maxIterationsOf(run, loop, definition) },
          }
        : { kind: 'noProgress', params: { step: loop.name, cause: 'remaining' } };
    const error = runError(draft, this.host.remediationContext(loop));
    const failed: RunStepRecord = {
      ...entry,
      status: assertStepMove(entry.status, 'failed'),
      finishedAt: this.host.now(),
      error: { ...error },
    };
    this.noticeEnded(run, definition, ended === null ? [] : [ended]);
    return this.host.failRunNow(run, definition, failed, `iterations:${why}`, items);
  }

  /** The notice of each batch that ended in [items] — once it is written. */
  private noticeEnded(
    run: StoredRun | null,
    definition: WorkflowDefinition,
    items: readonly RunItemRecord[],
  ): void {
    if (run === null) {
      return;
    }
    for (const item of items) {
      if (item.status === 'done') {
        this.host.notify(run, definition, 'itemDone', item);
      } else if (item.status === 'failed') {
        this.host.notify(run, definition, 'itemFailed', item);
      }
    }
  }
}

/** Whether the last two iterations of a `repeat` left as much to do as each other (S-71). */
function stuck(items: readonly RunItemRecord[], ended: RunItemRecord | null): boolean {
  const before = ended === null ? undefined : items.find((item) => item.index === ended.index - 1);
  const previous = before?.handoff?.remaining;
  const current = ended?.handoff?.remaining;
  return previous !== undefined && current !== undefined && remainingStuck(previous, current);
}

/** [entry] with its error closed — a failure the loop went past (`skip`), as `onError: continue` closes one. */
function closeError(entry: RunStepRecord): RunStepRecord {
  return entry.error === null ? entry : { ...entry, error: { ...entry.error, open: false } };
}
