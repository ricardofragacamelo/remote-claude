/** A command of the project to run (plan 34, B-10): the string as written, where, for how long. */
export interface CommandRequest {
  /** Run as written by `/bin/sh -c` (D-10) — never split, never quoted again. */
  readonly command: string;
  /** The folder, already through the allowlist (S-43). */
  readonly cwd: string;
  /** `null`, as long as it takes: an abort is what ends it (D-84). */
  readonly timeoutMs: number | null;
  /** The most bytes of output kept: past it, the start and the end, with a mark between (D-11). */
  readonly maxBytes: number;
  readonly signal?: AbortSignal;
}

/** How a command ended, and what it said — stdout and stderr together, in the order they came. */
export interface CommandResult {
  /** `null` when it did not end by itself: a timeout, an abort, a command that never started. */
  readonly exitCode: number | null;
  readonly durationMs: number;
  /** What was kept of the output: all of it, or the start and the end. */
  readonly output: Uint8Array;
  /** How many bytes it wrote in all. */
  readonly size: number;
  readonly truncated: boolean;
  readonly timedOut: boolean;
  readonly aborted: boolean;
}

/**
 * Runs the command of a verification (plan 34, B-10): a deadline that escalates from `SIGTERM` to
 * `SIGKILL`, an abort that kills it, the output kept within a ceiling — never a child left behind.
 * Its log line has the command, the folder, the code and the size — never the output (S-48).
 */
export interface CommandRunner {
  run(request: CommandRequest): Promise<CommandResult>;
}

export const COMMAND_RUNNER = Symbol('CommandRunner');
