import type { Principal } from '@domain/auth';
import { assertRecentlyAuthenticated, isWebOrigin } from '@domain/auth';
import { TerminalDimensionsInvalidError } from '../errors/terminal-dimensions-invalid.error';
import { TerminalDisabledError } from '../errors/terminal-disabled.error';
import { TerminalLimitReachedError } from '../errors/terminal-limit-reached.error';
import { TerminalWebOnlyError } from '../errors/terminal-web-only.error';

/**
 * The sentence a terminal's step-up refusal carries — what the person was about to do. The code is
 * the shared `STEP_UP_REQUIRED` (plan 17, B-33); the words are the terminal's.
 */
export const TERMINAL_STEP_UP_MESSAGE_KEY = 'terminal.error.stepUpRequired';

/** Ceiling of `cols` the wire schema cannot itself express (plan 12, D-06). */
export const TERMINAL_COLS_CEILING = 500;

/** Ceiling of `rows`, for the same reason as {@link TERMINAL_COLS_CEILING}. */
export const TERMINAL_ROWS_CEILING = 200;

/** The per-user and installation-wide ceilings a terminal may open against. */
export interface TerminalLimits {
  readonly maxPerUser: number;
  readonly maxConcurrent: number;
}

/** How many terminals are open right now — of the caller, and of everyone. */
export interface TerminalOpenCounts {
  readonly ofCaller: number;
  readonly total: number;
}

/**
 * Whether `principal` may open or reattach a terminal right now (plan 12, D-01, B-06).
 *
 * Interruptor, then origin, then step-up — **in this order**, stopping at the first that fails
 * (S-40): the interruptor is the cheapest check and the one that applies to the most people, so it
 * answers first; origin needs no clock; step-up is the one that sends somebody to the provider; it
 * is asked last so a user who was never going to be let in does not have to reauthenticate first to
 * find that out.
 *
 * @throws {TerminalDisabledError} the terminal is off for this user
 * @throws {TerminalWebOnlyError} the request did not come from the web
 * @throws {import('@domain/auth').StepUpRequiredError} no recent-enough credential, with
 *   {@link TERMINAL_STEP_UP_MESSAGE_KEY}
 */
export function assertTerminalCanOpen(
  enabledForUser: boolean,
  principal: Principal,
  webClientId: string,
  now: Date,
  stepUpWindowMs: number,
): void {
  if (!enabledForUser) {
    throw new TerminalDisabledError();
  }

  if (!isWebOrigin(principal, webClientId)) {
    throw new TerminalWebOnlyError();
  }

  assertRecentlyAuthenticated(principal, now, stepUpWindowMs, TERMINAL_STEP_UP_MESSAGE_KEY);
}

/**
 * Whether opening one more terminal keeps both ceilings — the caller's own, and the
 * installation's (plan 12, D-06, S-38, S-39).
 *
 * Checked **before** the spawn, against counts the caller reserves a slot in first (F1 · B-09) —
 * this function only compares numbers, it never looks at a registry itself.
 *
 * @throws {TerminalLimitReachedError} either ceiling is already at its limit
 */
export function assertWithinTerminalLimits(
  counts: TerminalOpenCounts,
  limits: TerminalLimits,
): void {
  if (counts.ofCaller >= limits.maxPerUser) {
    throw new TerminalLimitReachedError(limits.maxPerUser);
  }

  if (counts.total >= limits.maxConcurrent) {
    throw new TerminalLimitReachedError(limits.maxConcurrent);
  }
}

/**
 * Whether `cols`×`rows` is a size a terminal may be opened or resized to (plan 12, D-06, S-26).
 *
 * The floor (`cols` ≥ 2, `rows` ≥ 1) is already refused by the wire schema itself
 * (`TERMINAL_OPEN_PAYLOAD_LIMITS`); this is only the ceiling the schema's generator has no keyword
 * for.
 *
 * @throws {TerminalDimensionsInvalidError} past the ceiling
 */
export function assertValidTerminalDimensions(cols: number, rows: number): void {
  if (cols > TERMINAL_COLS_CEILING || rows > TERMINAL_ROWS_CEILING) {
    throw new TerminalDimensionsInvalidError(cols, rows);
  }
}
