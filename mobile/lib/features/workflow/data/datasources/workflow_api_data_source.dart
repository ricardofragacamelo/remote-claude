/// The routes of the workflows and their runs (plan 32, B-40). The client logs each call in `debug`,
/// without the bodies.
library;

import 'package:remote_claude/core/network/api_client.dart';

/// What the repository needs from the backend — each answer the decoded body.
abstract interface class WorkflowApiDataSource {
  /// `GET /workflows`.
  Future<Object?> list();

  /// `GET /workflows/:id`.
  Future<Object?> detail(String id);

  /// `GET /workflows/:id/versions/:number`.
  Future<Object?> version(String id, int version);

  /// `POST /workflows/:id/activation`.
  Future<Object?> activate(String id, Map<String, Object?> body);

  /// `DELETE /workflows/:id/activation`.
  Future<void> deactivate(String id);

  /// `PUT /workflows/pause`.
  Future<Object?> pause(Map<String, Object?> body);

  /// `POST /workflows/:id/runs`.
  Future<Object?> start(String id, Map<String, Object?> body);

  /// `GET /workflow-runs`.
  Future<Object?> runs();

  /// `GET /workflow-runs/:id`.
  Future<Object?> run(String id);

  /// `POST /workflow-runs/:id/:control`.
  Future<Object?> control(String id, String control);

  /// `POST /workflow-runs/:id/remediations`.
  Future<Object?> remedy(String id, Map<String, Object?> body);

  /// `GET /workflow-templates` (plan 34, B-34).
  Future<Object?> templates();

  /// `POST /workflow-templates/:id/runs`, with its `Idempotency-Key`.
  Future<Object?> startTemplate(String id, Map<String, Object?> body, String key);

  /// `POST /workflow-runs/:id/items/:index/:control` (plan 34, B-35).
  Future<Object?> controlItem(String id, int index, String control, Map<String, Object?> body);

  /// `GET /workflow-runs/:id/logs/:name`.
  Future<Object?> log(String id, String name);

  /// `GET /workflow-runs/:id/diff`, of one batch when [item] is given.
  Future<Object?> diff(String id, int? item);

  /// `GET /workflow-runs/:id/export?format=` written into the file of [target] as it arrives
  /// (plan 33, B-25); `false` when its cancel stopped it.
  Future<bool> export(String id, String format, RunExportTarget target);
}

/// Where an export of a run is written, how much arrived, and what stops it.
typedef RunExportTarget = ({
  String into,
  void Function(int received, int total) onProgress,
  TransferCancel cancel,
});

String _id(String id) => Uri.encodeComponent(id);

/// [WorkflowApiDataSource] over the one HTTP client.
class HttpWorkflowApiDataSource implements WorkflowApiDataSource {
  const HttpWorkflowApiDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Object?> list() => _api.get('/workflows');

  @override
  Future<Object?> detail(String id) => _api.get('/workflows/${_id(id)}');

  @override
  Future<Object?> version(String id, int version) =>
      _api.get('/workflows/${_id(id)}/versions/$version');

  @override
  Future<Object?> activate(String id, Map<String, Object?> body) =>
      _api.post('/workflows/${_id(id)}/activation', body: body);

  @override
  Future<void> deactivate(String id) async {
    await _api.delete('/workflows/${_id(id)}/activation');
  }

  @override
  Future<Object?> pause(Map<String, Object?> body) => _api.put('/workflows/pause', body: body);

  @override
  Future<Object?> start(String id, Map<String, Object?> body) =>
      _api.post('/workflows/${_id(id)}/runs', body: body);

  @override
  Future<Object?> runs() => _api.get('/workflow-runs');

  @override
  Future<Object?> run(String id) => _api.get('/workflow-runs/${_id(id)}');

  @override
  Future<Object?> control(String id, String control) =>
      _api.post('/workflow-runs/${_id(id)}/$control', body: const <String, Object?>{});

  @override
  Future<Object?> remedy(String id, Map<String, Object?> body) =>
      _api.post('/workflow-runs/${_id(id)}/remediations', body: body);

  @override
  Future<Object?> templates() => _api.get('/workflow-templates');

  @override
  Future<Object?> startTemplate(String id, Map<String, Object?> body, String key) => _api.post(
    '/workflow-templates/${_id(id)}/runs',
    body: body,
    headers: <String, Object?>{'Idempotency-Key': key},
  );

  @override
  Future<Object?> controlItem(String id, int index, String control, Map<String, Object?> body) =>
      _api.post('/workflow-runs/${_id(id)}/items/$index/$control', body: body);

  @override
  Future<Object?> log(String id, String name) =>
      _api.get('/workflow-runs/${_id(id)}/logs/${_id(name)}');

  @override
  Future<Object?> diff(String id, int? item) => _api.get(
    '/workflow-runs/${_id(id)}/diff',
    query: item == null ? null : <String, Object?>{'item': '$item'},
  );

  @override
  Future<bool> export(String id, String format, RunExportTarget target) async {
    final DownloadAnswer answer = await _api.download(
      '/workflow-runs/${_id(id)}/export',
      into: target.into,
      query: <String, Object?>{'format': format},
      onProgress: target.onProgress,
      cancel: target.cancel,
    );
    return !answer.cancelled;
  }
}
