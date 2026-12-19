import type { WorkflowRun, WorkflowRunStep } from '@remote-claude/contracts';

/** The most rows the timeline draws one by one: past it, the batches gather by step (D-14, S-122). */
export const GANTT_ROWS = 200;

/** One bar of the timeline: a step, a batch of it, or every batch of a step gathered. */
export interface GanttRow {
  readonly key: string;
  readonly step: string;
  /** The batch, as written — `null` for a step outside a loop and for a gathered row. */
  readonly item: string | null;
  readonly status: WorkflowRunStep['status'];
  /** Milliseconds from the start of the run. */
  readonly from: number;
  readonly to: number;
  /** A wait for a person, a time or another run — drawn in its own texture (S-121). */
  readonly waiting: boolean;
  /** The bars a gathered row stands for — 1 for a bar of its own. */
  readonly count: number;
  /** A gathered row, opened or closed. */
  readonly group: 'open' | 'closed' | null;
}

/** The waits drawn apart: a decision, a time, another run. */
const WAITS: ReadonlySet<string> = new Set(['decision', 'time', 'run', 'condition']);

const at = (instant: string | null): number | null =>
  instant === null ? null : new Date(instant).getTime();

/** Where a bar of [step] ends: its end, or — still on — now, or the moment the run stopped (S-124, S-125). */
function endOf(step: WorkflowRunStep, run: WorkflowRun, now: number): number {
  return at(step.finishedAt) ?? at(run.finishedAt) ?? now;
}

/** One bar per entry of the run that started, in the order of the run. */
function barsOf(run: WorkflowRun, now: number): GanttRow[] {
  const origin = at(run.startedAt) ?? now;
  return run.steps.flatMap((step) => {
    const start = at(step.startedAt);
    if (start === null) {
      return [];
    }
    return [
      {
        key: String(step.seq),
        step: step.step,
        item: step.item === null ? null : step.item.value || String(step.item.index + 1),
        status: step.status,
        from: start - origin,
        to: Math.max(start, endOf(step, run, now)) - origin,
        waiting: step.status === 'waiting' && WAITS.has(step.waitingFor ?? ''),
        count: 1,
        group: null,
      },
    ];
  });
}

/** The worst state of a group: failed over running over the rest — what its bar shows. */
function stateOf(rows: readonly GanttRow[]): WorkflowRunStep['status'] {
  const order: WorkflowRunStep['status'][] = ['failed', 'running', 'waiting', 'cancelled'];
  return (
    order.find((status) => rows.some((row) => row.status === status)) ??
    rows[0]?.status ??
    'succeeded'
  );
}

/** The batches of each step gathered in one row, opened when [opened] names the step (S-123). */
function gathered(rows: readonly GanttRow[], opened: ReadonlySet<string>): GanttRow[] {
  const out: GanttRow[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    if (row.item === null) {
      out.push(row);
      continue;
    }
    if (seen.has(row.step)) {
      continue;
    }
    seen.add(row.step);
    const batch = rows.filter((each) => each.step === row.step && each.item !== null);
    const open = opened.has(row.step);
    out.push({
      key: `group:${row.step}`,
      step: row.step,
      item: null,
      status: stateOf(batch),
      from: Math.min(...batch.map((each) => each.from)),
      to: Math.max(...batch.map((each) => each.to)),
      waiting: false,
      count: batch.length,
      group: open ? 'open' : 'closed',
    });
    if (open) {
      out.push(...batch);
    }
  }
  return out;
}

/**
 * The rows of the timeline of [run] at [now] (plan 42, B-22, D-14): a bar per step and per batch, from
 * its start to its end — or to now, or to where the run stopped —, in milliseconds from the start of
 * the run; past 200, the batches gather by step, [opened] the steps opened (S-122, S-123).
 */
export function ganttRows(
  run: WorkflowRun,
  now: number,
  opened: ReadonlySet<string> = new Set(),
): readonly GanttRow[] {
  const rows = barsOf(run, now);
  return rows.length > GANTT_ROWS ? gathered(rows, opened) : rows;
}

/** How long the timeline spans: the end of its last bar, at least a second. */
export function spanOf(rows: readonly GanttRow[]): number {
  return Math.max(1_000, ...rows.map((row) => row.to));
}

/** The zoom of the timeline: from the whole run on the screen to 16 times wider (S-127). */
export const ZOOM_MIN = 1;
export const ZOOM_MAX = 16;

export function zoomed(zoom: number, by: number): number {
  return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom * by));
}
