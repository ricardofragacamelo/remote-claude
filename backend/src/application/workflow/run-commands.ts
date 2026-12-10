import type { CommandRequest, CommandResult, CommandRunner } from './ports/command-runner.port';
import type { WaitFact } from './ports/workflow-action.port';

/** What a run is told when its command ended: the fact its step waits for. */
export type CommandWake = (runId: string, fact: WaitFact) => Promise<unknown>;

/** A command that never ran — its process could not start, or the runner threw. */
function failedToRun(): CommandResult {
  return {
    exitCode: null,
    durationMs: 0,
    output: new Uint8Array(),
    size: 0,
    truncated: false,
    timedOut: false,
    aborted: false,
  };
}

/**
 * The commands of the verifications, run off the line of their run (plan 34, B-10, B-12): a step
 * starts one and waits (`command`), so a control reaches the run while `npm test` runs; the end of
 * the command wakes the run with what it did. One command per run at a time — a run has one step in
 * course —, and aborting the run kills it (S-45).
 */
export class RunCommands {
  private readonly running = new Map<string, AbortController>();
  private wake: CommandWake | null = null;
  private crashed: (runId: string, error: unknown) => void = () => undefined;

  constructor(private readonly runner: CommandRunner) {}

  /** Who is woken when a command ends — the executor, once it exists — and who hears it failing. */
  attach(wake: CommandWake, crashed: (runId: string, error: unknown) => void): void {
    this.wake = wake;
    this.crashed = crashed;
  }

  /**
   * Starts [request] for [runId]; its end wakes the run with a `command` fact named [token], carrying
   * [carried] and the result.
   */
  start(
    runId: string,
    token: string,
    request: CommandRequest,
    carried: Readonly<Record<string, unknown>>,
  ): void {
    const abort = new AbortController();
    this.running.set(runId, abort);
    void this.runner
      .run({ ...request, signal: abort.signal })
      .catch((error: unknown) => {
        // Said, and the run told the command never ran: a verification that cannot start fails.
        this.crashed(runId, error);
        return failedToRun();
      })
      .then((result) => {
        if (this.running.get(runId) === abort) {
          this.running.delete(runId);
        }
        return this.wake?.(runId, {
          kind: 'command',
          reference: token,
          data: { ...carried, result },
        });
      })
      .catch((error: unknown) => {
        this.crashed(runId, error);
      });
  }

  /** Kills the command [runId] has running — `false` when it has none. */
  abort(runId: string): boolean {
    const abort = this.running.get(runId);
    if (abort === undefined) {
      return false;
    }
    this.running.delete(runId);
    abort.abort();
    return true;
  }

  /** Whether [runId] has a command running. */
  isRunning(runId: string): boolean {
    return this.running.has(runId);
  }
}
