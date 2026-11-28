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
export {
  LOG_TRAIL_RETRY_AFTER_SECONDS,
  LogTrailUnavailableError,
} from './errors/log-trail-unavailable.error';
export { HealthRunRateLimitedError } from './errors/health-run-rate-limited.error';
export { HealthCheckUnknownError } from './errors/health-check-unknown.error';
export {
  aggregateHealth,
  HEALTH_CATEGORIES,
  HEALTH_STATUSES,
  isProblem,
  viewOfOutcome,
} from './value-objects/health-result.value-object';
export type {
  HealthAddendum,
  HealthCategory,
  HealthDetails,
  HealthItemView,
  HealthOutcome,
  HealthParam,
  HealthParams,
  HealthStatus,
  HealthVerdict,
  HealthViewer,
} from './value-objects/health-result.value-object';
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
export {
  isLogLevel,
  isReserved,
  LOG_LEVELS,
  levelRank,
} from './value-objects/log-level.value-object';
export type { LogLevel } from './value-objects/log-level.value-object';
export { headOf, isFollowEcho, readLogLine } from './value-objects/log-record.value-object';
export type { LogHead, LogRecord } from './value-objects/log-record.value-object';
export { LogCursor } from './value-objects/log-cursor.value-object';
export {
  hasTerms,
  matchesHead,
  matchesTerms,
  searchTerms,
} from './value-objects/log-filter.value-object';
export type { LogFilter, SearchTerms } from './value-objects/log-filter.value-object';
export { fitLogLine } from './services/fit-log-line';
export type { FittedLine } from './services/fit-log-line';
export { redactLogRecord, redactText } from './services/redact-log-record';
export type { RedactedLogRecord } from './services/redact-log-record';
export { pairIoEdges } from './services/pair-io-edges';
export type { EdgeLine, IoPair } from './services/pair-io-edges';
