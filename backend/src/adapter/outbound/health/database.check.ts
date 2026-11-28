import { HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type { HealthCheck, MigrationLedger } from '@application/diagnostics';
import type { DatabaseProbe } from '@application/health';
import type { HealthOutcome } from '@domain/diagnostics';

/**
 * `database` (plan 18, B-25): the same `SELECT 1` as the public `GET /health` — reachable or not
 * (S-90).
 */
export class DatabaseHealthCheck implements HealthCheck {
  readonly id = 'database';
  readonly category = 'database';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly probe: DatabaseProbe) {}

  async run(): Promise<HealthOutcome> {
    return (await this.probe.isReachable())
      ? { status: 'ok', messageKey: 'diagnostics.check.database' }
      : { status: 'fail', reason: 'HEALTH_DATABASE_UNREACHABLE' };
  }
}

/** How many names of migrations an item lists — the rest are counted. */
const NAMES_SHOWN = 10;

/**
 * `migrations` (plan 18, B-25): the migrations the code knows against the ones the database
 * recorded — one the code knows and the database lacks is pending (S-91); one the database has and
 * the code does not know means the backend is older than the database (S-92). Both name which.
 */
export class MigrationsHealthCheck implements HealthCheck {
  readonly id = 'migrations';
  readonly category = 'database';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly ledger: MigrationLedger) {}

  async run(): Promise<HealthOutcome> {
    const { known, applied } = await this.ledger.read();
    const recorded = new Set(applied);
    const knownSet = new Set(known);
    const pending = known.filter((name) => !recorded.has(name));
    const ahead = applied.filter((name) => !knownSet.has(name));

    if (pending.length > 0) {
      return { status: 'fail', reason: 'HEALTH_MIGRATIONS_PENDING', params: listed(pending) };
    }
    if (ahead.length > 0) {
      return { status: 'fail', reason: 'HEALTH_MIGRATIONS_AHEAD', params: listed(ahead) };
    }
    return {
      status: 'ok',
      messageKey: 'diagnostics.check.migrations',
      params: { count: known.length },
    };
  }
}

function listed(names: readonly string[]): { count: number; names: string } {
  return { count: names.length, names: names.slice(0, NAMES_SHOWN).join(', ') };
}
