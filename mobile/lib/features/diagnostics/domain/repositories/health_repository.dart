/// What the health screen needs from the outside world (plan 18, B-43).
library;

import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';

/// The routes of the health of the installation.
abstract interface class HealthRepository {
  /// `GET /diagnostics/health` — the report of the last 30 s when there is one.
  Future<HealthReport> read();

  /// `POST /diagnostics/health/run` — every check again, or only [checks].
  Future<HealthReport> run({List<String>? checks});
}
