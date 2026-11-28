import type { LogTrail, OperatorPolicy } from '@application/diagnostics';
import { SlidingWindowPace } from '@application/shared';
import type { UserId } from '@domain/auth';
import { LogTrailUnavailableError, OperatorRequiredError } from '@domain/diagnostics';
import { AgentTimeoutError } from '@domain/engine';
import { ProbeInProgressError, ProbeRateLimitedError } from '@domain/engines/claude';
import { SessionLimitReachedError } from '@domain/session';
import type { Clock } from '@domain/shared';
import type { ModelCheck, ModelCheckOutcome } from './ports/model-check.port';

/** How many active probes the installation takes in {@link PROBE_WINDOW_MS} (D-40). */
export const PROBE_LIMIT = 3;

/** The window of {@link PROBE_LIMIT} — ten minutes. */
export const PROBE_WINDOW_MS = 10 * 60_000;

/** What a probe that never reached an answer says, as the stable word the screen translates. */
function reasonOf(error: unknown): string {
  if (error instanceof SessionLimitReachedError) return 'sessionLimit';
  if (error instanceof AgentTimeoutError) return 'timeout';
  return 'unavailable';
}

/**
 * `POST /engines/claude/diagnostics/probe` (plan 18, B-26, D-14): one real minimal prompt — the test
 * of the connection of plan 13, the same `query()` with `settingSources: ['project']` and the
 * `PreToolUse` hook as every other, no tool allowed — because only a real answer says the
 * installation answers.
 *
 * It spends the quota of whoever owns the machine, so it is the **operator's** (S-102), on a click,
 * **one at a time** for the whole installation (S-103), paced (three in ten minutes), and written to
 * the trail as `engine.diagnosticsProbed` — the engine in the payload, the result and the duration,
 * never the text exchanged (S-104). What it found is data of the answer, never an error: a CLI that
 * died, did not answer or had no slot is `failed`, with the word for why.
 */
export class ProbeEngineUseCase {
  private running = false;
  private readonly pace = new SlidingWindowPace(
    PROBE_LIMIT,
    PROBE_WINDOW_MS,
    (limit, retryAfterSeconds) => new ProbeRateLimitedError(limit, retryAfterSeconds),
  );

  constructor(
    private readonly engine: string,
    private readonly operators: OperatorPolicy,
    private readonly check: ModelCheck,
    private readonly trail: LogTrail,
    private readonly clock: Clock,
    private readonly failed: (error: unknown) => void,
  ) {}

  /**
   * @throws {OperatorRequiredError} the caller does not operate the installation — nothing ran
   * @throws {ProbeInProgressError} another probe is running
   * @throws {ProbeRateLimitedError} three probes already ran in the last ten minutes
   * @throws {LogTrailUnavailableError} the trail did not take the fact — the answer is withheld
   */
  async execute(caller: UserId): Promise<ModelCheckOutcome> {
    if (!this.operators.isOperator(caller)) {
      throw new OperatorRequiredError();
    }
    if (this.running) {
      throw new ProbeInProgressError();
    }
    this.pace.take(this.engine, this.clock.now());

    this.running = true;
    const started = this.clock.now().getTime();
    try {
      const outcome = { ...(await this.answer()), at: this.clock.now() };
      await this.record(caller, outcome, Math.max(0, outcome.at.getTime() - started));
      return outcome;
    } finally {
      this.running = false;
    }
  }

  private async answer(): Promise<Omit<ModelCheckOutcome, 'at'>> {
    const started = this.clock.now().getTime();
    try {
      return await this.check.run(null);
    } catch (error) {
      this.failed(error);
      return {
        result: 'failed',
        model: null,
        latencyMs: Math.max(0, this.clock.now().getTime() - started),
        costUsd: null,
        reason: reasonOf(error),
      };
    }
  }

  private async record(
    caller: UserId,
    outcome: ModelCheckOutcome,
    durationMs: number,
  ): Promise<void> {
    try {
      await this.trail.execute({
        userId: caller,
        kind: 'engine.diagnosticsProbed',
        subjectId: this.engine,
        subjectLabel: this.engine,
        details: {
          engine: this.engine,
          result: outcome.result,
          reason: outcome.reason,
          durationMs,
        },
        at: outcome.at,
      });
    } catch (error) {
      throw new LogTrailUnavailableError(error);
    }
  }
}
