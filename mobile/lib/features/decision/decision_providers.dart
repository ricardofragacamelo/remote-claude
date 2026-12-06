/// Wiring of the decision feature: its composition root.
///
/// Same reason as the auth feature's — see `auth_providers.dart`.
library;

import 'package:remote_claude/features/decision/domain/repositories/decision_feed.dart';
import 'package:remote_claude/core/logging/logger_provider.dart';
import 'package:remote_claude/core/network/api_client_provider.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/decision/data/datasources/decision_api_data_source.dart';
import 'package:remote_claude/features/decision/data/datasources/decision_ws_data_source.dart';
import 'package:remote_claude/features/decision/data/repositories/decision_repository_impl.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_repository.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'decision_providers.g.dart';

/// The box's edge of the backend.
@Riverpod(keepAlive: true)
DecisionApiDataSource decisionApiDataSource(Ref ref) =>
    HttpDecisionApiDataSource(ref.watch(apiClientProvider));

/// The box repository.
@Riverpod(keepAlive: true)
DecisionRepository decisionRepository(Ref ref) =>
    DecisionRepositoryImpl(ref.watch(decisionApiDataSourceProvider));

/// The box's edge of the socket — one per connection, gone with it.
@Riverpod(keepAlive: true)
DecisionFeed decisionWsDataSource(Ref ref) {
  final DecisionWsDataSource source = DecisionWsDataSource(
    ref.watch(wsClientProvider),
    logger: ref.watch(appLoggerProvider),
  );
  ref.onDispose(source.dispose);
  return source;
}
