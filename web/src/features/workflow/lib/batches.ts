import type {
  WorkflowRun,
  WorkflowRunDecision,
  WorkflowRunError,
  WorkflowRunItem,
  WorkflowRunStep,
} from '@remote-claude/contracts';

/** A run and the batches it shows — what the parts of its panel are drawn from. */
export interface RunAndBatches {
  readonly run: WorkflowRun;
  readonly batches: readonly WorkflowRunItem[];
}

/** The states a batch is finished in — what the progress counts (S-181). */
const SETTLED: ReadonlySet<string> = new Set(['done', 'skipped', 'failed']);

/** The states a batch is at work in — the one "Watch" opens (S-186). */
const AT_WORK: ReadonlySet<string> = new Set(['running', 'verifying', 'fixing']);

/**
 * The batches a run shows: of each loop, only those of its latest entry — a loop visited again has
 * batches of its own, and the earlier ones are history of the timeline (plan 34, B-05).
 */
export function batchesOf(run: Pick<WorkflowRun, 'items'>): readonly WorkflowRunItem[] {
  const items = run.items ?? [];
  const latest = new Map<string, number>();
  for (const item of items) {
    latest.set(item.loop, Math.max(latest.get(item.loop) ?? 0, item.loopSeq));
  }
  return items.filter((item) => latest.get(item.loop) === item.loopSeq);
}

/** How far the batches went: settled, done, and how many there are (S-181). */
export function progressOf(items: readonly WorkflowRunItem[]): {
  readonly settled: number;
  readonly done: number;
  readonly total: number;
} {
  return {
    settled: items.filter((item) => SETTLED.has(item.status)).length,
    done: items.filter((item) => item.status === 'done').length,
    total: items.length,
  };
}

/** The batch at work now — the newest one, when several are. */
export function currentBatch(items: readonly WorkflowRunItem[]): WorkflowRunItem | null {
  return items.filter((item) => AT_WORK.has(item.status)).at(-1) ?? null;
}

/** What a batch is called: its label, or — an iteration of a `repeat` — its number. */
export function batchName(item: Pick<WorkflowRunItem, 'label' | 'index'>): string {
  return item.label ?? `#${String(item.index + 1)}`;
}

/** The entries of the timeline a batch ran — of its own loop entry only. */
export function stepsOf(
  run: Pick<WorkflowRun, 'steps'>,
  item: Pick<WorkflowRunItem, 'loop' | 'loopSeq' | 'index'>,
): readonly WorkflowRunStep[] {
  const next =
    run.steps.find((step) => step.step === item.loop && step.seq > item.loopSeq)?.seq ??
    Number.POSITIVE_INFINITY;
  return run.steps.filter(
    (step) => step.item?.index === item.index && step.seq > item.loopSeq && step.seq < next,
  );
}

/** What a batch cost, in the unit of the run — `null` when no step of it says. */
export function costOf(steps: readonly WorkflowRunStep[]): string | null {
  const costs = steps.flatMap((step) => (step.cost === null ? [] : [Number(step.cost)]));
  return costs.length === 0 ? null : costs.reduce((sum, cost) => sum + cost, 0).toFixed(2);
}

/** How long a batch took, or has taken so far. */
export function durationOf(
  item: Pick<WorkflowRunItem, 'startedAt' | 'finishedAt'>,
  now: number,
): number | null {
  if (item.startedAt === null) {
    return null;
  }
  const end = item.finishedAt === null ? now : Date.parse(item.finishedAt);
  return Math.max(0, end - Date.parse(item.startedAt));
}

/** The decisions a batch opened. */
export function decisionsOf(
  run: Pick<WorkflowRun, 'decisions'>,
  steps: readonly WorkflowRunStep[],
): readonly WorkflowRunDecision[] {
  const seqs = new Set(steps.map((step) => step.seq));
  return run.decisions.filter((decision) => seqs.has(decision.seq));
}

/** An error of the timeline, with the entry it belongs to. */
export interface StepError {
  readonly step: WorkflowRunStep;
  readonly error: WorkflowRunError;
}

/** Every error of the timeline, the resolved ones included, in order (S-183). */
export function errorsOf(steps: readonly WorkflowRunStep[]): readonly StepError[] {
  return steps.flatMap((step) => (step.error === null ? [] : [{ step, error: step.error }]));
}

/** What a verification counted, when its summary says — "112 passed" (S-182). */
export function verificationLine(item: Pick<WorkflowRunItem, 'verification'>): string | null {
  const verification = item.verification;
  if (verification === null) {
    return null;
  }
  const first = verification.summary.split('\n').find((line) => line.trim() !== '');
  return first?.trim() ?? null;
}

/** Why a batch was skipped, as far as its record says (D-80). */
export type SkipReason =
  { readonly kind: 'error'; readonly error: WorkflowRunError } | { readonly kind: 'control' };

/**
 * Why [item] was skipped: the error a `skipItem` remedied, when one of its steps had it; otherwise it
 * was skipped without an error — by a control, or with a batch it waited for (D-80).
 */
export function skipReasonOf(
  run: Pick<WorkflowRun, 'steps' | 'remediations'>,
  item: Pick<WorkflowRunItem, 'loop' | 'loopSeq' | 'index'>,
): SkipReason {
  for (const { step, error } of errorsOf(stepsOf(run, item))) {
    const remedied = run.remediations.some(
      (entry) => entry.errorSeq === step.seq && entry.action === 'skipItem',
    );
    if (remedied) {
      return { kind: 'error', error };
    }
  }
  return { kind: 'control' };
}

/** Whether a run has ended — and its panel is the report (S-185). */
export function hasEnded(status: string): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'stopped';
}
