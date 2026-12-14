/// The flow repository: the graph of a run, and the graph of a workflow's active (or latest) version
/// (plan 36, B-27, B-30). A body this build cannot read is an unexpected failure; a refusal is the
/// server's own.
library;

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/workflow_flow/data/datasources/flow_api_data_source.dart';
import 'package:remote_claude/features/workflow_flow/data/mappers/flow_graph_mapper.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/domain/repositories/run_graph_repository.dart';

T _read<T>(T? value) => value ?? (throw const UnexpectedFailure(traceId: unknownTraceId));

/// [RunGraphRepository] over the backend's HTTP API.
class RunGraphRepositoryImpl implements RunGraphRepository {
  const RunGraphRepositoryImpl(this._api);

  final FlowApiDataSource _api;

  @override
  Future<RunFlow> runGraph(String runId, {int? item}) async =>
      _read(runFlowFrom(await _api.runGraph(runId, item)));

  @override
  Future<FlowGraph?> workflowGraph(String workflowId) async {
    final ({int version, bool latest, FlowGraph? graph}) drawn = _read(
      versionToDrawFrom(await _api.detail(workflowId)),
    );
    if (drawn.latest) {
      return drawn.graph;
    }
    return _read(versionGraphFrom(await _api.version(workflowId, drawn.version))).graph;
  }
}
