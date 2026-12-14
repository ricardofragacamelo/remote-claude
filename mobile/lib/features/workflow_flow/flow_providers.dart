/// Wiring of the flow feature (plan 36, F5): its composition root.
///
/// Same reason as the auth feature's — see `auth_providers.dart`.
library;

import 'package:remote_claude/core/network/api_client_provider.dart';
import 'package:remote_claude/features/workflow_flow/data/datasources/flow_api_data_source.dart';
import 'package:remote_claude/features/workflow_flow/data/repositories/run_graph_repository_impl.dart';
import 'package:remote_claude/features/workflow_flow/domain/repositories/run_graph_repository.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'flow_providers.g.dart';

/// The flow's edge of the backend.
@Riverpod(keepAlive: true)
FlowApiDataSource flowApiDataSource(Ref ref) => HttpFlowApiDataSource(ref.watch(apiClientProvider));

/// The flow repository.
@Riverpod(keepAlive: true)
RunGraphRepository runGraphRepository(Ref ref) =>
    RunGraphRepositoryImpl(ref.watch(flowApiDataSourceProvider));
