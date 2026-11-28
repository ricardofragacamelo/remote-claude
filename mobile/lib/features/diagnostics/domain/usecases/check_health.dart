/// The health of the installation (plan 18, B-43).
library;

import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/health_repository.dart';

/// Reads the report, or checks again.
class CheckHealth {
  const CheckHealth(this._health);

  final HealthRepository _health;

  /// The report — the backend's cached one when it has one (D-16).
  Future<HealthReport> read() => _health.read();

  /// Every check again, or only [checks].
  Future<HealthReport> run({List<String>? checks}) => _health.run(checks: checks);
}
