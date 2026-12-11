import { assertItemMove, dependentsOf, isItemSettled, loopsAround } from '@domain/workflow';
import type { Handoff, ItemStatus, WorkflowDefinition, WorkflowStep } from '@domain/workflow';
import type { RunItemRecord, RunStepRecord, StoredRun } from './ports/workflow-run.repository';

/**
 * The batches of a run, as the engine reads them (plan 34, B-05, B-06): which loop is in course and
 * which batch of it — read from the run itself, never kept beside it. A loop is in course while its
 * entry is (`running`, `waiting`); its batch is the last one that started.
 */

/** The entry of [loop] in course in [run], or `null`. */
export function loopEntryOf(
  run: Pick<StoredRun, 'steps'>,
  loop: string,
  added: readonly RunStepRecord[] = [],
): RunStepRecord | null {
  const entries = [...run.steps, ...added].filter(
    (entry) => entry.step === loop && (entry.status === 'running' || entry.status === 'waiting'),
  );
  return entries.at(-1) ?? null;
}

/** The batches of the loop entry [loopSeq], in order. */
export function itemsOf(run: Pick<StoredRun, 'items'>, loopSeq: number): readonly RunItemRecord[] {
  return run.items.filter((item) => item.loopSeq === loopSeq);
}

/**
 * The batch of the loop entry [loopSeq] in course: the one being worked — a resumption may bring an
 * earlier one back (plan 34, B-16) —, or else the last one that started.
 */
export function currentItemOf(
  run: Pick<StoredRun, 'items'>,
  loopSeq: number,
): RunItemRecord | null {
  const started = itemsOf(run, loopSeq).filter((item) => item.startedAt !== null);
  // One at work before one blocked: a batch parked while another runs is not the one in course (B-25).
  return (
    started.filter((item) => item.status !== 'blocked' && IN_COURSE.has(item.status)).at(-1) ??
    started.filter((item) => IN_COURSE.has(item.status)).at(-1) ??
    started.at(-1) ??
    null
  );
}

/** Where a batch is while its steps run, or wait for a person. */
const IN_COURSE: ReadonlySet<string> = new Set(['running', 'verifying', 'fixing', 'blocked']);

/** The batch the step [name] runs for — of its innermost loop — or `null` at the top. */
export function itemAt(
  run: Pick<StoredRun, 'steps' | 'items'>,
  definition: WorkflowDefinition,
  name: string,
): RunItemRecord | null {
  const [loop] = loopsAround(definition, name);
  const entry = loop === undefined ? null : loopEntryOf(run, loop.name);
  return entry === null ? null : currentItemOf(run, entry.seq);
}

/** What a batch shows of itself in a template, and in the timeline: its label, or its number. */
export function itemText(item: RunItemRecord): string {
  return item.label ?? `#${String(item.index + 1)}`;
}

/**
 * What templates read inside a loop (S-20): `item` — the place, the label, the value of the batch of
 * the innermost loop —, `iteration` of the innermost `repeat`, and the `as` of every loop around.
 */
export function loopScope(
  run: Pick<StoredRun, 'steps' | 'items'>,
  definition: WorkflowDefinition,
  name: string,
): Readonly<Record<string, unknown>> {
  const scope: Record<string, unknown> = {};
  for (const loop of loopsAround(definition, name)) {
    const entry = loopEntryOf(run, loop.name);
    const item = entry === null ? null : currentItemOf(run, entry.seq);
    if (item === null) {
      continue;
    }
    const alias = loop.fields['as'];
    if (typeof alias === 'string' && !(alias in scope)) {
      scope[alias] = item.value ?? itemText(item);
    }
    if (!('item' in scope)) {
      scope['item'] = {
        index: item.index,
        number: item.index + 1,
        label: itemText(item),
        value: item.value,
      };
    }
    if (loop.action === 'repeat' && !('iteration' in scope)) {
      scope['iteration'] = item.index + 1;
    }
  }
  return scope;
}

/** The notes the batches of [run] left, in order — what `run.handoffs` reads (B-04). */
export function handoffsOf(run: Pick<StoredRun, 'items'>): readonly Handoff[] {
  return run.items.flatMap((item) => (item.handoff === null ? [] : [item.handoff]));
}

/** [item] moved to [status] — the move checked against the table (S-17). */
export function movedItem(
  item: RunItemRecord,
  status: ItemStatus,
  now: Date,
  change: Partial<RunItemRecord> = {},
): RunItemRecord {
  return {
    ...item,
    ...change,
    status: assertItemMove(item.status, status),
    startedAt: item.startedAt ?? now,
    finishedAt: isItemSettled(status) ? now : null,
  };
}

/**
 * Where a batch goes when one of its steps starts (§8.3): a `verify` verifies it; a session after a
 * verification fixes it — one more attempt —; any other step works on it, and one that waited or
 * failed goes back to work. Every session is one more visit.
 */
export function itemOnStart(item: RunItemRecord, step: WorkflowStep, now: Date): RunItemRecord {
  const visits = item.visits + (step.action === 'session.start' ? 1 : 0);
  // A batch that had failed is back at work first — a remediation retried one of its steps (S-87).
  const base =
    item.status === 'pending' || item.status === 'failed' ? movedItem(item, 'running', now) : item;
  if (step.action === 'verify') {
    return movedItem(base, 'verifying', now);
  }
  if (
    step.action === 'session.start' &&
    (base.status === 'verifying' || base.status === 'fixing')
  ) {
    const attempts = base.attempts + (base.status === 'verifying' ? 1 : 0);
    return movedItem(base, 'fixing', now, { attempts, visits });
  }
  const working: ItemStatus = base.status === 'blocked' ? 'running' : base.status;
  return movedItem(base, working, now, { visits });
}

/** The note an output carries, when the step's output is a handoff. */
export function handoffIn(output: Readonly<Record<string, unknown>> | null): Handoff | null {
  const handoff = output?.['handoff'];
  return typeof handoff === 'object' && handoff !== null ? (handoff as Handoff) : null;
}

/** A batch of the loop entry [loopSeq] about to start. */
export function newItem(
  loop: WorkflowStep,
  loopSeq: number,
  index: number,
  item: {
    readonly label: string | null;
    readonly labelOrigin: 'user' | 'agent';
    readonly value: unknown;
  },
): RunItemRecord {
  return {
    loop: loop.name,
    loopSeq,
    index,
    label: item.label,
    labelOrigin: item.labelOrigin,
    value: item.value,
    status: 'pending',
    attempts: 0,
    visits: 0,
    startedAt: null,
    finishedAt: null,
    handoff: null,
    verification: null,
    commit: null,
  };
}

/** The folder the batches of [run] are worked in: the one of its last session, or `null`. */
export function lastWorkspace(run: Pick<StoredRun, 'steps'>): string | null {
  for (const entry of [...run.steps].reverse()) {
    const workspace = entry.session?.workspace;
    if (typeof workspace === 'string' && workspace !== '') {
      return workspace;
    }
  }
  return null;
}

/**
 * [item] skipped — and the batches still to run that declared they wait for it (plan 34, S-84): a
 * person who skips a batch skips what was built on it.
 */
export function skippedWithDependents(
  run: Pick<StoredRun, 'items'>,
  item: RunItemRecord,
  now: Date,
): RunItemRecord[] {
  const batches = itemsOf(run, item.loopSeq);
  const dependents = dependentsOf(
    batches.map((batch) => batch.value),
    item.index,
  );
  return [
    movedItem(item, 'skipped', now),
    ...batches
      .filter((batch) => dependents.includes(batch.index) && batch.status === 'pending')
      .map((batch) => movedItem(batch, 'skipped', now)),
  ];
}
