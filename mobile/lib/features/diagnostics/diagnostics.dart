/// The public surface of the `diagnostics` feature: the diagnostics of this phone (plan 05, B-11),
/// and the health and the logs of the installation (plan 18, F4) — with what the app's composition
/// needs to put them in place: the address of a filter, the host of "see in the logs", and the
/// registry an engine's extension joins the health screen by.
library;

export 'presentation/engine_health.dart' show EngineHealthExtension, registerEngineHealth;
export 'presentation/logs_address.dart' show logFilterFromQuery;
export 'presentation/pages/diagnostics_page.dart' show DiagnosticsPage;
export 'presentation/pages/health_page.dart' show HealthPage;
export 'presentation/pages/logs_page.dart' show LogsPage;
export 'presentation/pages/trace_page.dart' show TracePage;
export 'presentation/widgets/diagnostics_entry_icon.dart'
    show DiagnosticsEntryIcon, DiagnosticsMenuButton;
export 'presentation/widgets/operator_trace_links.dart' show OperatorTraceLinks;
