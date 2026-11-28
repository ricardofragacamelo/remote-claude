import { HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type { HealthCheck, LogStore, LogTeeFailures } from '@application/diagnostics';
import type { HealthOutcome } from '@domain/diagnostics';
import type { Clock } from '@domain/shared';
import type { LogLevelState } from '@remote-claude/contracts';

/**
 * Below this window, a buffer that is already letting lines go keeps too little to read back an
 * incident that happened while nobody was looking (D-39).
 */
export const LOG_BUFFER_SHORT_WINDOW_MS = 15 * 60_000;

const MINUTE_MS = 60_000;

/**
 * `logBuffer` (plan 18, B-25): what the memory of the log holds — the bytes, the window, the lines
 * that left for lack of room — and the lines the tee could not hand it (S-24). Letting lines go with
 * less than a quarter of an hour kept is `HEALTH_LOG_BUFFER_EVICTING` (S-98); a tee that failed is a
 * `warn` of its own, because stdout still has every line. Off (`RC_LOG_BUFFER_BYTES=0`) is `skipped`.
 */
export class LogBufferHealthCheck implements HealthCheck {
  readonly id = 'logBuffer';
  readonly category = 'server';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(
    private readonly store: Pick<LogStore, 'stats'>,
    private readonly tee: LogTeeFailures,
    private readonly clock: Clock,
  ) {}

  run(): Promise<HealthOutcome> {
    const stats = this.store.stats();
    const failures = this.tee.failures;

    if (!stats.enabled) {
      return Promise.resolve({ status: 'skipped', messageKey: 'diagnostics.check.logBufferOff' });
    }

    const now = this.clock.now().getTime();
    const windowMs = stats.oldestAt === null ? 0 : now - stats.oldestAt.getTime();
    const minutes = Math.floor(windowMs / MINUTE_MS);
    const operator = {
      details: {
        bytes: stats.bytes,
        lines: stats.lines,
        evicted: stats.evicted,
        failures,
        oldestAt: stats.oldestAt?.toISOString() ?? null,
        startedAt: stats.startedAt.toISOString(),
      },
    };
    const params = { minutes, failures };

    return Promise.resolve(
      this.verdict(stats.evicted > 0 && windowMs < LOG_BUFFER_SHORT_WINDOW_MS, failures, {
        params,
        operator,
      }),
    );
  }

  private verdict(
    evicting: boolean,
    failures: number,
    parts: Pick<HealthOutcome, 'params' | 'operator'>,
  ): HealthOutcome {
    if (evicting) {
      return { ...parts, status: 'warn', reason: 'HEALTH_LOG_BUFFER_EVICTING' };
    }
    if (failures > 0) {
      return { ...parts, status: 'warn', messageKey: 'diagnostics.check.logBufferFailures' };
    }
    return { ...parts, status: 'ok', messageKey: 'diagnostics.check.logBuffer' };
  }
}

/** What the level of the backend is now — the use case of the level, seen from the health. */
export interface LogLevelReading {
  state(): LogLevelState;
}

/**
 * `logLevel` (plan 18, B-25, D-06): the level now against `LOG_LEVEL`. Raised for longer than
 * `RC_LOG_LEVEL_ELEVATED_WARN_MINUTES` is `HEALTH_LOG_LEVEL_ELEVATED` — a level nobody remembered to
 * put back is a slow leak and a full disk (R-05, S-133); raised for less, or at the configured
 * level, `ok`. Who raised it is the operator's to see.
 */
export class LogLevelHealthCheck implements HealthCheck {
  readonly id = 'logLevel';
  readonly category = 'server';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(
    private readonly levels: LogLevelReading,
    private readonly clock: Clock,
    private readonly warnAfterMinutes: number,
  ) {}

  run(): Promise<HealthOutcome> {
    const state = this.levels.state();

    if (state.elevatedSince === null) {
      return Promise.resolve({
        status: 'ok',
        messageKey: 'diagnostics.check.logLevel',
        params: { level: state.current },
      });
    }

    const elapsedMs = this.clock.now().getTime() - Date.parse(state.elevatedSince);
    const minutes = Math.floor(elapsedMs / MINUTE_MS);
    const raised = {
      params: { level: state.current, configured: state.configured, minutes },
      details: { since: state.elevatedSince },
      operator: { params: { by: state.changedBy ?? '' }, details: { by: state.changedBy } },
    };

    return Promise.resolve(
      elapsedMs > this.warnAfterMinutes * MINUTE_MS
        ? { ...raised, status: 'warn', reason: 'HEALTH_LOG_LEVEL_ELEVATED' }
        : { ...raised, status: 'ok', messageKey: 'diagnostics.check.logLevelRaised' },
    );
  }
}
