/// The routes the flow reads (plan 36, B-27). The client logs each call in `debug`, without the
/// bodies.
library;

import 'package:remote_claude/core/network/api_client.dart';

/// What the repository needs from the backend — each answer the decoded body.
abstract interface class FlowApiDataSource {
  /// `GET /workflow-runs/:id/graph`, of batch [item] when given.
  Future<Object?> runGraph(String runId, int? item);

  /// `GET /workflows/:id`.
  Future<Object?> detail(String workflowId);

  /// `GET /workflows/:id/versions/:number`.
  Future<Object?> version(String workflowId, int version);
}

String _id(String id) => Uri.encodeComponent(id);

/// [FlowApiDataSource] over the one HTTP client.
class HttpFlowApiDataSource implements FlowApiDataSource {
  const HttpFlowApiDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Object?> runGraph(String runId, int? item) => _api.get(
    '/workflow-runs/${_id(runId)}/graph',
    query: item == null ? null : <String, Object?>{'item': item},
  );

  @override
  Future<Object?> detail(String workflowId) => _api.get('/workflows/${_id(workflowId)}');

  @override
  Future<Object?> version(String workflowId, int version) =>
      _api.get('/workflows/${_id(workflowId)}/versions/$version');
}
