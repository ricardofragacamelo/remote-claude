import { IllegalTransitionError } from '../services/run-state';

/**
 * A batch of a run (plan 34, B-05; proposal §8.3): its own state, beside the state of the run and of
 * the steps it runs.
 *
 * ```
 * pending ──► running ──► verifying ──┬──► done
 *               ▲            │        ├──► skipped     (a person's decision)
 *               └── fixing ◄─┘        ├──► blocked     (waiting for a decision)
 *                                     └──► failed
 * ```
 */
export const ITEM_STATUSES = [
  'pending',
  'running',
  'verifying',
  'fixing',
  'blocked',
  'done',
  'skipped',
  'failed',
] as const;

export type ItemStatus = (typeof ITEM_STATUSES)[number];

/**
 * Who wrote the label of a batch (D-07): `user` — the workflow or the form; `agent` — a planner or a
 * `remaining`, even after a person edited it. Only a label of the `user` goes in a push.
 */
export type ItemLabelOrigin = 'user' | 'agent';

/**
 * Where a batch may go from each state. `done` and `skipped` are the end; a `failed` batch goes back
 * to work only by a remediation that retries it.
 */
export const ITEM_TRANSITIONS: Readonly<Record<ItemStatus, readonly ItemStatus[]>> = {
  pending: ['running', 'skipped', 'failed'],
  running: ['verifying', 'fixing', 'blocked', 'done', 'skipped', 'failed'],
  verifying: ['fixing', 'blocked', 'done', 'skipped', 'failed'],
  fixing: ['verifying', 'running', 'blocked', 'done', 'skipped', 'failed'],
  blocked: ['running', 'verifying', 'fixing', 'done', 'skipped', 'failed'],
  done: [],
  skipped: [],
  failed: ['running', 'fixing', 'skipped'],
};

/** Whether a batch in [from] may go to [to] — staying where it is always may. */
export function canMoveItem(from: ItemStatus, to: ItemStatus): boolean {
  return from === to || ITEM_TRANSITIONS[from].includes(to);
}

/** @throws {IllegalTransitionError} the move is not in the table (S-17) */
export function assertItemMove(from: ItemStatus, to: ItemStatus): ItemStatus {
  if (!canMoveItem(from, to)) {
    throw new IllegalTransitionError('item', from, to);
  }
  return to;
}

/** Whether a batch is over — nothing moves it again. */
export function isItemSettled(status: ItemStatus): boolean {
  return ITEM_TRANSITIONS[status].length === 0;
}
