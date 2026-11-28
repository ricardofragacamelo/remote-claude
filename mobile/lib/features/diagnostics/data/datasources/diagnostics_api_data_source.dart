/// The routes of `/diagnostics/*` over the one HTTP client (plan 18, B-37, B-43).
///
/// It knows the paths and nothing else: the credential, the trace, the language, the logging of
/// both edges and the conversion of a refusal into a `Failure` are the client's. The log route
/// logs the path and the status, never a line it read (R-02).
library;

import 'package:remote_claude/core/network/api_client.dart';

/// What the repositories need from the backend.
abstract interface class DiagnosticsApiDataSource {
  Future<Object?> capabilities();
  Future<Object?> page(Map<String, Object?> query);
  Future<Object?> facets(Map<String, Object?> query);
  Future<Object?> trace(String traceId);
  Future<Object?> level();
  Future<Object?> setLevel(String level);
  Future<Object?> revertLevel();

  /// Writes the export of [query] into the file at [into].
  Future<void> export(Map<String, Object?> query, {required String into});
  Future<Object?> health();
  Future<Object?> runHealth(List<String>? checks);
}

/// [DiagnosticsApiDataSource] over the one HTTP client.
class HttpDiagnosticsApiDataSource implements DiagnosticsApiDataSource {
  const HttpDiagnosticsApiDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Object?> capabilities() => _api.get('/diagnostics/capabilities');

  @override
  Future<Object?> page(Map<String, Object?> query) => _api.get('/diagnostics/logs', query: query);

  @override
  Future<Object?> facets(Map<String, Object?> query) =>
      _api.get('/diagnostics/logs/facets', query: query);

  @override
  Future<Object?> trace(String traceId) =>
      _api.get('/diagnostics/logs/traces/${Uri.encodeComponent(traceId)}');

  @override
  Future<Object?> level() => _api.get('/diagnostics/log-level');

  @override
  Future<Object?> setLevel(String level) =>
      _api.put('/diagnostics/log-level', body: <String, Object?>{'level': level});

  @override
  Future<Object?> revertLevel() => _api.delete('/diagnostics/log-level');

  @override
  Future<void> export(Map<String, Object?> query, {required String into}) => _api.download(
    '/diagnostics/logs/export',
    into: into,
    query: query,
    onProgress: (int received, int total) {},
  );

  @override
  Future<Object?> health() => _api.get('/diagnostics/health');

  @override
  Future<Object?> runHealth(List<String>? checks) => _api.post(
    '/diagnostics/health/run',
    body: checks == null ? <String, Object?>{} : <String, Object?>{'checks': checks},
  );
}
