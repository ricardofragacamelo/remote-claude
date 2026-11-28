import type {
  DiagnosticsHealthReportPayload,
  DiagnosticsHealthReportPayloadItemsItem,
} from '@remote-claude/contracts';

import type { UserId } from '@domain/auth';
import {
  aggregateHealth,
  HealthCheckUnknownError,
  HealthRunRateLimitedError,
  viewOfOutcome,
} from '@domain/diagnostics';
import type { HealthOutcome, HealthViewer } from '@domain/diagnostics';
import type { Clock } from '@domain/shared';
import { SingleFlight, SlidingWindowPace } from '@application/shared';
import type { Scheduler } from '@application/shared';
import type { HealthCheck } from './ports/health-check.port';
import type { OperatorPolicy } from './ports/operator-policy.port';

/** How long a run of the checks is the answer of `GET /diagnostics/health` (D-16). */
export const HEALTH_CACHE_MS = 30_000;

/** How many times a minute one user may say "check again" (D-16). */
export const HEALTH_RUNS_PER_MINUTE = 6;

/** What the executor tells the log of a check that did not answer well — the report goes out anyway. */
export interface HealthRunLog {
  crashed(check: string, error: unknown): void;
  timedOut(check: string, timeoutMs: number): void;
}

/** One check, as one run left it. */
interface RanCheck {
  readonly check: HealthCheck;
  readonly outcome: HealthOutcome;
  readonly durationMs: number;
}

/** One run of a set of checks. */
interface HealthRun {
  readonly at: Date;
  readonly traceId: string | null;
  readonly items: readonly RanCheck[];
}

/** Whichever key a crashed or a timed-out item falls back to — the executor's own reasons. */
const FALLBACK_KEY = 'diagnostics.reason.checkCrashed';

/**
 * The executor of the health of the installation (plan 18, B-24, D-16).
 *
 * - every check **in parallel**, each with its own deadline: one that does not answer is a
 *   `timeout` (`HEALTH_CHECK_TIMEOUT`) without holding the others back (S-84), one that throws is a
 *   `fail` (`HEALTH_CHECK_CRASHED`), logged — the report always goes out (S-85);
 * - the verdict is the domain's pure aggregation (S-86);
 * - a run is the answer for 30 s (S-87), and a run under way is the one everybody asking meanwhile
 *   waits for (S-89); "check again" is paced, six a minute per user (S-88);
 * - what each viewer sees of an item is filtered **here**, by role (D-09, S-108).
 */
export class RunHealthChecksUseCase {
  private last: HealthRun | null = null;
  private readonly running = new SingleFlight<HealthRun>();
  private readonly pace: SlidingWindowPace;

  constructor(
    private readonly checks: readonly HealthCheck[],
    private readonly operators: OperatorPolicy,
    private readonly clock: Clock,
    private readonly scheduler: Scheduler,
    private readonly log: HealthRunLog,
  ) {
    this.pace = new SlidingWindowPace(
      HEALTH_RUNS_PER_MINUTE,
      60_000,
      (limit, retryAfterSeconds) => new HealthRunRateLimitedError(limit, retryAfterSeconds),
    );
  }

  /** The report — the one of the last 30 s when there is one. */
  async read(caller: UserId, traceId: string | null): Promise<DiagnosticsHealthReportPayload> {
    const last = this.last;

    if (last !== null && this.clock.now().getTime() - last.at.getTime() < HEALTH_CACHE_MS) {
      return this.view(last, caller, true);
    }

    return this.view(await this.runAll(traceId), caller, false);
  }

  /**
   * Runs again — every check, or only the ones named.
   *
   * @throws {HealthRunRateLimitedError} the caller already asked six times this minute
   * @throws {HealthCheckUnknownError} a name that is no check of this installation — nothing ran
   */
  async run(
    caller: UserId,
    traceId: string | null,
    only?: readonly string[],
  ): Promise<DiagnosticsHealthReportPayload> {
    const chosen = only === undefined || only.length === 0 ? null : this.chosen(only);
    this.pace.take(caller.value, this.clock.now());

    if (chosen === null) {
      return this.view(await this.runAll(traceId), caller, false);
    }

    const key = chosen.map((check) => check.id).join('\u0000');
    const run = await this.running.run(key, () => this.execute(chosen, traceId));
    this.merge(run);
    return this.view(run, caller, false);
  }

  /** The checks named, in the order the installation lists them. */
  private chosen(only: readonly string[]): readonly HealthCheck[] {
    const present = this.present();
    const unknown = only.filter((id) => !present.some((check) => check.id === id));

    if (unknown.length > 0) {
      throw new HealthCheckUnknownError(unknown);
    }

    return present.filter((check) => only.includes(check.id));
  }

  /** The checks of the modules that are on (S-105). */
  private present(): readonly HealthCheck[] {
    return this.checks.filter((check) => check.available?.() ?? true);
  }

  private runAll(traceId: string | null): Promise<HealthRun> {
    return this.running.run('', async () => {
      const run = await this.execute(this.present(), traceId);
      this.last = run;
      return run;
    });
  }

  /** "Check only this one" refreshes its item in the report everybody else reads. */
  private merge(run: HealthRun): void {
    const last = this.last;
    if (last === null) {
      return;
    }

    const fresh = new Map(run.items.map((item) => [item.check.id, item]));
    this.last = { ...last, items: last.items.map((item) => fresh.get(item.check.id) ?? item) };
  }

  private async execute(
    checks: readonly HealthCheck[],
    traceId: string | null,
  ): Promise<HealthRun> {
    const at = this.clock.now();
    const items = await Promise.all(checks.map((check) => this.one(check)));

    return { at, traceId, items };
  }

  private async one(check: HealthCheck): Promise<RanCheck> {
    const started = this.clock.now().getTime();
    const outcome = await this.bounded(check);

    return { check, outcome, durationMs: Math.max(0, this.clock.now().getTime() - started) };
  }

  /** The check's answer, or the executor's own when it threw or ran out of time. */
  private bounded(check: HealthCheck): Promise<HealthOutcome> {
    return new Promise<HealthOutcome>((resolve) => {
      const cancel = this.scheduler.after(check.timeoutMs, () => {
        this.log.timedOut(check.id, check.timeoutMs);
        resolve({ status: 'timeout', reason: 'HEALTH_CHECK_TIMEOUT' });
      });

      check.run().then(
        (outcome) => {
          cancel();
          resolve(outcome);
        },
        (error: unknown) => {
          cancel();
          this.log.crashed(check.id, error);
          resolve({ status: 'fail', reason: 'HEALTH_CHECK_CRASHED' });
        },
      );
    });
  }

  private view(run: HealthRun, caller: UserId, cached: boolean): DiagnosticsHealthReportPayload {
    const viewer: HealthViewer = {
      subject: caller.value,
      operator: this.operators.isOperator(caller),
    };
    const items = run.items.map((item) => itemOf(item, viewer));

    return {
      status: aggregateHealth(items.map((item) => item.status)),
      checkedAt: run.at.toISOString(),
      cached,
      ...(run.traceId === null ? {} : { traceId: run.traceId }),
      items,
    };
  }
}

/** One item on the wire, as `viewer` is allowed to see it. */
function itemOf(item: RanCheck, viewer: HealthViewer): DiagnosticsHealthReportPayloadItemsItem {
  const view = viewOfOutcome(item.outcome, viewer, FALLBACK_KEY);
  const params: Record<string, unknown> = item.check.engine
    ? { ...view.params, engine: item.check.engine.id }
    : { ...view.params };

  return {
    id: item.check.id,
    category: item.check.category,
    ...(item.check.engine === undefined ? {} : { engine: item.check.engine }),
    status: view.status,
    ...(view.reason === undefined ? {} : { reason: view.reason }),
    messageKey: view.messageKey,
    params,
    ...(view.fixKey === undefined ? {} : { fixKey: view.fixKey }),
    durationMs: item.durationMs,
    ...(view.details === undefined ? {} : { details: { ...view.details } }),
  };
}
