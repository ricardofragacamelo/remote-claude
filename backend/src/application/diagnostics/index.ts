/** Public surface of the `diagnostics` use cases (plan 18). */
export { LOG_STORE } from './ports/log-store.port';
export type { HeldLogLine, LogBufferStats, LogScan, LogStore } from './ports/log-store.port';
export { LOG_LEVEL_CONTROL } from './ports/log-level-control.port';
export type { LogLevelControl } from './ports/log-level-control.port';
export { OPERATOR_POLICY } from './ports/operator-policy.port';
export type { OperatorPolicy } from './ports/operator-policy.port';
export type { LogTrail } from './ports/log-trail.port';
export { compile, LogReading, toLogEntry } from './log-reading';
export type { CompiledFilter } from './log-reading';
export { QueryLogsUseCase, TRACE_MAX_ENTRIES } from './query-logs.use-case';
export type { LogPageRequest } from './query-logs.use-case';
export {
  describedFilter,
  EXPORT_MAX_BYTES,
  EXPORT_MAX_LINES,
  ExportLogsUseCase,
} from './export-logs.use-case';
export type { ExportCut, LogExport } from './export-logs.use-case';
export { ChangeLogLevelUseCase } from './change-log-level.use-case';
export { ReadCapabilitiesUseCase } from './read-capabilities.use-case';
export {
  FollowLogsUseCase,
  LOG_FOLLOW_FRAMES_PER_SECOND,
  LOG_FOLLOW_LINES_PER_FRAME,
  LOG_FOLLOW_SCAN_PER_LOOK,
} from './follow-logs.use-case';
export type {
  LogBatch,
  LogFollowing,
  LogFollowObserver,
  LogFollowRequest,
  LogFollowResetReason,
  LogFollowSettings,
  LogFollowSink,
} from './follow-logs.use-case';
export {
  HEALTH_CACHE_MS,
  HEALTH_RUNS_PER_MINUTE,
  RunHealthChecksUseCase,
} from './run-health-checks.use-case';
export type { HealthRunLog } from './run-health-checks.use-case';
export {
  ENGINE_HEALTH_CHECK_TIMEOUT_MS,
  HEALTH_CHECK_TIMEOUT_MS,
  HEALTH_CHECKS,
} from './ports/health-check.port';
export type { EngineLabel, HealthCheck } from './ports/health-check.port';
export type { ResourceGauge } from './ports/resource-gauge.port';
export { ENGINE_HEALTH_EXTENSIONS } from './ports/engine-health.port';
export type { EngineHealthExtension, EngineLogin } from './ports/engine-health.port';
export {
  ALLOWLIST_INSPECTOR,
  AUDIT_PURGE_STATUS,
  GATEWAY_CENSUS,
  IDENTITY_PROBE,
  SESSION_CENSUS,
  WORKFLOW_CENSUS,
} from './ports/health-sources.port';
export type {
  AllowlistInspection,
  AllowlistInspector,
  AuditPurgeStatus,
  DiskSpace,
  GatewayCensus,
  IdentityProbe,
  InspectedRoot,
  LogTeeFailures,
  MigrationLedger,
  MailConfiguration,
  PushConfiguration,
  SessionCensus,
  WorkflowCensus,
} from './ports/health-sources.port';
