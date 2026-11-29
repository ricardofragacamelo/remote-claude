/// The scripted backend's knobs of plan 18 (B-34, B-42), from the app's side of the run.
///
/// The same door the Playwright suite knocks on (`e2e/fixtures/diagnostics.ts`), reached the way the
/// app reaches the backend — through the web of the stack, under `/api`. It makes a dependency of the
/// health answer as gone, one at a time; no container of the stack is ever stopped.
library;

import 'package:dio/dio.dart';
import 'package:remote_claude/core/config/app_config.dart';

import 'e2e_environment.dart';

/// Where the scripted backend serves the knobs — never part of the product's own entry point.
const String _door = '/e2e/diagnostics';

/// The knobs of the health.
class DiagnosticsDoor {
  DiagnosticsDoor(BuildConfig build)
    : _dio = Dio(BaseOptions(baseUrl: '${talkingThrough(build).apiBaseUrl}$_door'));

  final Dio _dio;

  /// Makes exactly [faults] answer as gone — empty brings every one of them back.
  Future<void> failing(List<String> faults) =>
      _dio.put<Object?>('/health-faults', data: <String, Object?>{'failing': faults});
}
