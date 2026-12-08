import type { WorkflowRunStep, WorkflowRunSummary } from '@remote-claude/contracts';

import type { RunControl } from '../types/workflow';

/** The states a run is still in the engine's hands in. */
export const ACTIVE_STATUSES: ReadonlySet<string> = new Set([
  'queued',
  'running',
  'waiting',
  'paused',
  'interrupted',
]);

/** The controls of each state; a run going with a pause asked holds the resume instead (S-203). */
const CONTROLS: Readonly<Record<string, readonly RunControl[]>> = {
  running: ['pause', 'stop', 'abort'],
  waiting: ['pause', 'stop', 'abort'],
  paused: ['resume', 'stop', 'abort'],
  queued: ['stop'],
  failed: ['stop'],
  interrupted: ['stop'],
  stopped: ['continue'],
};

/** Whether a run has not ended — an imported one in such a state was in course when exported. */
export function inCourse(status: string): boolean {
  return ACTIVE_STATUSES.has(status);
}

/**
 * Which controls a run offers in its state (S-203): pause only going, resume only paused — and none
 * at all for an imported run, which is history (plan 33, B-22, S-124).
 */
export function controlsOf(
  run: Pick<WorkflowRunSummary, 'status' | 'position'> & {
    readonly origin?: WorkflowRunSummary['origin'];
  },
): readonly RunControl[] {
  if (run.origin === 'imported') {
    return [];
  }
  const controls = CONTROLS[run.status] ?? [];
  return run.position?.hold?.kind === 'pause'
    ? controls.map((control) => (control === 'pause' ? 'resume' : control))
    : controls;
}

/** The runs, the active ones first, then the newest (S-197). */
export function activeFirst<T extends Pick<WorkflowRunSummary, 'status' | 'startedAt'>>(
  runs: readonly T[],
): T[] {
  const rank = (run: T): number => (ACTIVE_STATUSES.has(run.status) ? 0 : 1);
  return [...runs].sort(
    (a, b) => rank(a) - rank(b) || (b.startedAt ?? '').localeCompare(a.startedAt ?? ''),
  );
}

/** [steps] with [step] in its place — the same `seq` replaced, a new one added in order (S-186). */
export function withStep(
  steps: readonly WorkflowRunStep[],
  step: WorkflowRunStep,
): WorkflowRunStep[] {
  return [...steps.filter((entry) => entry.seq !== step.seq), step].sort((a, b) => a.seq - b.seq);
}

/** How long, as `1h 02m`, `3m 05s`, `12s` — `null` stays empty. */
export function durationText(ms: number | null): string {
  if (ms === null) {
    return '';
  }
  const seconds = Math.round(ms / 1_000);
  const hours = Math.floor(seconds / 3_600);
  const minutes = Math.floor((seconds % 3_600) / 60);
  if (hours > 0) {
    return `${String(hours)}h ${String(minutes).padStart(2, '0')}m`;
  }
  return minutes > 0
    ? `${String(minutes)}m ${String(seconds % 60).padStart(2, '0')}s`
    : `${String(seconds)}s`;
}
