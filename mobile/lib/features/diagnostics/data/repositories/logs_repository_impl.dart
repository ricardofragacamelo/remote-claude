/// The log repositories: the HTTP edge and the socket's, behind the domain's doors (plan 18, B-37).
library;

import 'package:remote_claude/features/diagnostics/data/datasources/diagnostics_api_data_source.dart';
import 'package:remote_claude/features/diagnostics/data/datasources/log_follow_ws_data_source.dart';
import 'package:remote_claude/features/diagnostics/data/engines/share_folder.dart';
import 'package:remote_claude/features/diagnostics/data/mappers/diagnostics_mapper.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_follow.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/logs_repository.dart';

/// [LogsRepository] over HTTP.
class LogsRepositoryImpl implements LogsRepository {
  LogsRepositoryImpl(this._api, this._folder, {DateTime Function()? now})
    : _now = now ?? DateTime.now;

  final DiagnosticsApiDataSource _api;
  final ShareFolder _folder;
  final DateTime Function() _now;

  /// How many lines a page asks for — a screenful many times over, under the route's 1 000.
  static const int pageLimit = 500;

  @override
  Future<LogCapabilities> capabilities() async => capabilitiesFrom(await _api.capabilities());

  @override
  Future<LogPage> page(LogFilter filter, {String? before, String? after}) async => pageFrom(
    await _api.page(<String, Object?>{
      ...filterQuery(filter),
      'before': ?before,
      'after': ?after,
      'limit': pageLimit,
    }),
  );

  @override
  Future<LogFacets> facets(LogFilter filter) async =>
      facetsFrom(await _api.facets(filterQuery(filter)));

  @override
  Future<LogTrace> trace(String traceId) async => traceFrom(await _api.trace(traceId));

  @override
  Future<BackendLevel> level() async => backendLevelFrom(await _api.level());

  @override
  Future<BackendLevel> setLevel(LogLevel level) async =>
      backendLevelFrom(await _api.setLevel(level.name));

  @override
  Future<BackendLevel> revertLevel() async => backendLevelFrom(await _api.revertLevel());

  /// The file is named by the app — `backend-log-<UTC>.jsonl` — and kept until the next share
  /// replaces it: the app that receives it reads it after the sheet closes (D-53).
  @override
  Future<ExportedLog> export(LogFilter filter) async {
    final String stamp = _now().toUtc().toIso8601String().replaceAll(RegExp('[:.]'), '-');
    final String name = 'backend-log-$stamp.jsonl';
    final String path = await _folder.fresh(name);

    await _api.export(filterQuery(filter), into: path);
    return ExportedLog(path: path, name: name);
  }
}

/// [LogFollowRepository] over the one socket.
class LogFollowRepositoryImpl implements LogFollowRepository {
  const LogFollowRepositoryImpl(this._source);

  final LogFollowWsDataSource _source;

  @override
  Stream<LogFollowUpdate> get updates => _source.updates;

  @override
  String? follow(LogFilter filter, {String? afterCursor}) =>
      _source.follow(filter, afterCursor: afterCursor);

  @override
  bool unfollow(String followId) => _source.unfollow(followId);
}
