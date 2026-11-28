/**
 * Public surface of the `diagnostics` feature — Logs and diagnostics: the health of the installation
 * (with the connection and the round trip), and the backend's own log, two screens under one entry
 * of the navigation (plan 18, D-08).
 */
export { ConnectionPanel } from './components/ConnectionPanel';
export { PingPanel } from './components/PingPanel';
export { usePingStore } from './store/ping.store';
export type { PingRequest, Pong } from './types/ping';
export { droppedLogsSearch, LOG_LEVELS, logsSearchKey, readLogsSearch } from './lib/logs-search';
export { useDroppedFilters } from './hooks/useDroppedFilters';
export { validateLogsSearch } from './store/dropped-filters.store';
export type { LogLevel, LogsSearch, LogsSearchKey } from './lib/logs-search';
export { LogsScreen } from './components/LogsScreen';
export { BackendLevelStatusItem } from './components/BackendLevelStatusItem';
export { BrowserDebugStatusItem } from './components/BrowserDebugStatusItem';
export { DiagnosticsNavBadge } from './components/DiagnosticsNavBadge';
export { LOG_SHORTCUT_COMMANDS } from './hooks/useLogCommands';
export { useLogsTraceLink } from './hooks/useLogsTraceLink';
export { logsScreenHelp } from './lib/logs-help';
export { HealthScreen } from './components/HealthScreen';
export { HEALTH_SHORTCUT_COMMANDS } from './hooks/useHealthCommands';
export { healthScreenHelp } from './lib/health-items';
export { engineHealthExtensions } from './lib/engine-health';
export type { EngineHealthExtension } from './lib/engine-health';
