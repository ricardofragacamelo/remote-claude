/**
 * Public surface of the `diagnostics` domain (plan 18): the backend reading its own log back, and
 * the health of the installation, item by item.
 *
 * It is not `diag` — the round trip of the gateway and the versions of "About" — nor the public
 * `GET /health` the start script probes: those stay what they are, and this module only reads
 * them through ports, like any other consumer (docs/architecture/backend/03-modules.md).
 */
export { OperatorRequiredError } from './errors/operator-required.error';
export { LogCursorInvalidError } from './errors/log-cursor-invalid.error';
export { LogFollowLimitError } from './errors/log-follow-limit.error';
export type { LogFollowLimitScope } from './errors/log-follow-limit.error';
export { HealthRunRateLimitedError } from './errors/health-run-rate-limited.error';
export {
  ENGINE_HEALTH_REASONS,
  HEALTH_REASONS,
  healthReasonText,
  isHealthReason,
} from './value-objects/health-reason.value-object';
export type {
  EngineHealthReason,
  HealthReason,
  HealthReasonText,
} from './value-objects/health-reason.value-object';
