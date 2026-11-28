/// Wiring of the diagnostics feature: its composition root (plan 18, F4).
///
/// Same reason as the auth feature's — see `auth_providers.dart`: the presentation never reaches
/// `data/`, and this file, outside it, is where the two meet.
library;

import 'dart:async';

import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/network/api_client_provider.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/diagnostics/data/datasources/diagnostics_api_data_source.dart';
import 'package:remote_claude/features/diagnostics/data/datasources/log_follow_ws_data_source.dart';
import 'package:remote_claude/features/diagnostics/data/engines/channel_sharer.dart';
import 'package:remote_claude/features/diagnostics/data/engines/share_folder.dart';
import 'package:remote_claude/features/diagnostics/data/repositories/health_repository_impl.dart';
import 'package:remote_claude/features/diagnostics/data/repositories/logs_repository_impl.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/health_repository.dart';
import 'package:remote_claude/features/diagnostics/domain/repositories/logs_repository.dart';
import 'package:remote_claude/features/diagnostics/domain/usecases/check_health.dart';
import 'package:remote_claude/features/diagnostics/domain/usecases/follow_logs.dart';
import 'package:remote_claude/features/diagnostics/domain/usecases/read_logs.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'diagnostics_providers.g.dart';

/// The routes of `/diagnostics/*`.
@Riverpod(keepAlive: true)
DiagnosticsApiDataSource diagnosticsApiDataSource(Ref ref) =>
    HttpDiagnosticsApiDataSource(ref.watch(apiClientProvider));

/// Where a file waits for the share sheet.
@Riverpod(keepAlive: true)
ShareFolder shareFolder(Ref ref) => ShareFolder();

/// The log routes.
@Riverpod(keepAlive: true)
LogsRepository logsRepository(Ref ref) =>
    LogsRepositoryImpl(ref.watch(diagnosticsApiDataSourceProvider), ref.watch(shareFolderProvider));

/// The health routes.
@Riverpod(keepAlive: true)
HealthRepository healthRepository(Ref ref) =>
    HealthRepositoryImpl(ref.watch(diagnosticsApiDataSourceProvider));

/// The socket's edge for following the log.
@Riverpod(keepAlive: true)
LogFollowWsDataSource logFollowWsDataSource(Ref ref) {
  final LogFollowWsDataSource source = LogFollowWsDataSource(
    ref.watch(wsClientProvider),
    logger: ref.watch(appLoggerProvider),
  );
  ref.onDispose(() => unawaited(source.dispose()));
  return source;
}

/// The follow repository.
@Riverpod(keepAlive: true)
LogFollowRepository logFollowRepository(Ref ref) =>
    LogFollowRepositoryImpl(ref.watch(logFollowWsDataSourceProvider));

/// The system's share sheet.
@Riverpod(keepAlive: true)
Sharer sharer(Ref ref) =>
    ChannelSharer(logger: ref.watch(appLoggerProvider), folder: ref.watch(shareFolderProvider));

/// Reads the log, and steers its level.
@Riverpod(keepAlive: true)
ReadLogs readLogs(Ref ref) => ReadLogs(ref.watch(logsRepositoryProvider));

/// Follows the log live.
@Riverpod(keepAlive: true)
FollowLogs followLogs(Ref ref) => FollowLogs(ref.watch(logFollowRepositoryProvider));

/// Reads the health, or checks again.
@Riverpod(keepAlive: true)
CheckHealth checkHealth(Ref ref) => CheckHealth(ref.watch(healthRepositoryProvider));
