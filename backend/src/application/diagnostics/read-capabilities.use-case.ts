import type { DiagnosticsCapabilitiesPayload } from '@remote-claude/contracts';

import type { UserId } from '@domain/auth';
import type { ChangeLogLevelUseCase } from './change-log-level.use-case';
import type { LogStore } from './ports/log-store.port';
import type { OperatorPolicy } from './ports/operator-policy.port';

/**
 * What the screen of the logs may do for this caller (plan 18, B-12) — **the one route of the logs
 * open to whoever is not an operator**: it says whether they are one, and whether anybody is, so the
 * screen can explain without asking for a line. The level and the buffer only an operator is told.
 */
export class ReadCapabilitiesUseCase {
  constructor(
    private readonly operators: OperatorPolicy,
    private readonly store: LogStore,
    private readonly levels: ChangeLogLevelUseCase,
  ) {}

  execute(caller: UserId): DiagnosticsCapabilitiesPayload {
    const operator = this.operators.isOperator(caller);
    const base = { operator, operatorsConfigured: this.operators.configured };

    if (!operator) {
      return base;
    }

    const stats = this.store.stats();

    return {
      ...base,
      logLevel: this.levels.state(),
      buffer: {
        enabled: stats.enabled,
        bytes: stats.bytes,
        oldestAt: stats.oldestAt?.toISOString() ?? null,
        startedAt: stats.startedAt.toISOString(),
        evicted: stats.evicted,
      },
    };
  }
}
