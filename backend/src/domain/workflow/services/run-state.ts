import type { RunStatus, StepStatus } from '../value-objects/run-status.value-object';

/**
 * Where a run may go from each state (proposal §8.3; plan 32, B-19). A `failed` run still moves: a
 * remediation takes it back to `running` (retry) or closes it `stopped`. `succeeded` and `stopped`
 * are the end.
 */
export const RUN_TRANSITIONS: Readonly<Record<RunStatus, readonly RunStatus[]>> = {
  queued: ['running', 'failed', 'stopped'],
  running: ['running', 'waiting', 'paused', 'succeeded', 'failed', 'stopped', 'interrupted'],
  waiting: ['running', 'waiting', 'paused', 'succeeded', 'failed', 'stopped', 'interrupted'],
  paused: ['running', 'failed', 'stopped'],
  interrupted: ['running', 'failed', 'stopped'],
  // A person takes a failed batch over (plan 34, B-16): the run waits, paused, for it back.
  failed: ['running', 'paused', 'stopped'],
  succeeded: [],
  // A stopped run can be continued from where it stopped (§11.2; plan 32, B-29, S-147).
  stopped: ['running'],
};

/** Where one execution of a step may go from each state. Settled entries never move again. */
export const STEP_TRANSITIONS: Readonly<Record<StepStatus, readonly StepStatus[]>> = {
  pending: ['running', 'skipped', 'cancelled'],
  // A step whose request the person answered first ends `skipped` (plan 35, S-65).
  running: ['waiting', 'succeeded', 'failed', 'skipped', 'cancelled'],
  waiting: ['running', 'succeeded', 'failed', 'skipped', 'cancelled'],
  succeeded: [],
  failed: [],
  skipped: [],
  cancelled: [],
};

/**
 * A transition outside the tables — a bug of the engine, never something a person did: the
 * executor checks the state before it asks for a move.
 */
export class IllegalTransitionError extends Error {
  constructor(
    readonly subject: 'run' | 'step' | 'item',
    readonly from: string,
    readonly to: string,
  ) {
    super(`a ${subject} cannot go from ${from} to ${to}`);
    this.name = 'IllegalTransitionError';
  }
}

/** Whether a run in [from] may go to [to]. */
export function canMoveRun(from: RunStatus, to: RunStatus): boolean {
  return RUN_TRANSITIONS[from].includes(to);
}

/** @throws {IllegalTransitionError} the move is not in the table */
export function assertRunMove(from: RunStatus, to: RunStatus): RunStatus {
  if (!canMoveRun(from, to)) {
    throw new IllegalTransitionError('run', from, to);
  }
  return to;
}

/** @throws {IllegalTransitionError} the move is not in the table */
export function assertStepMove(from: StepStatus, to: StepStatus): StepStatus {
  if (!STEP_TRANSITIONS[from].includes(to)) {
    throw new IllegalTransitionError('step', from, to);
  }
  return to;
}
