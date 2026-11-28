import { HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type { HealthCheck, ResourceGauge } from '@application/diagnostics';
import type { HealthOutcome } from '@domain/diagnostics';

/**
 * One gauge of what the installation holds open, as an item of the `resources` category (plan 18,
 * B-27): its count and its ceiling, `warn` at the ceiling when the gauge has a sentence for it. A
 * gauge whose module is off is absent from the report (S-105).
 */
export class ResourceGaugeHealthCheck implements HealthCheck {
  readonly id: string;
  readonly category = 'resources';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly gauge: ResourceGauge) {
    this.id = gauge.id;
  }

  available(): boolean {
    return this.gauge.available();
  }

  run(): Promise<HealthOutcome> {
    const count = this.gauge.count();
    const limit = this.gauge.limit();
    const params = limit === null ? { count } : { count, limit };
    const atLimitKey = this.gauge.atLimit?.messageKey;

    return Promise.resolve(
      limit !== null && count >= limit && atLimitKey !== undefined
        ? { status: 'warn', messageKey: atLimitKey, params, details: params }
        : { status: 'ok', messageKey: this.gauge.messageKey, params, details: params },
    );
  }
}
