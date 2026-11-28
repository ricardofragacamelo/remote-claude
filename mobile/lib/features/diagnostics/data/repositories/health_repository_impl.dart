/// The health repository: the routes of the health, behind the domain's door (plan 18, B-43).
library;

import 'package:remote_claude/features/diagnostics/data/datasources/diagnostics_api_data_source.dart';
import 'package:remote_claude/features/diagnostics/data/mappers/diagnostics_mapper.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/health_repository.dart';

/// [HealthRepository] over HTTP.
class HealthRepositoryImpl implements HealthRepository {
  const HealthRepositoryImpl(this._api);

  final DiagnosticsApiDataSource _api;

  @override
  Future<HealthReport> read() async => healthFrom(await _api.health());

  @override
  Future<HealthReport> run({List<String>? checks}) async =>
      healthFrom(await _api.runHealth(checks));
}
