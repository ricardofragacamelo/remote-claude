/// The routes of the decision box (plan 31, B-08).
library;

import 'package:remote_claude/core/network/api_client.dart';

/// What the repository needs from the backend.
abstract interface class DecisionApiDataSource {
  /// `GET /decisions?status=open` — the decoded body.
  Future<Object?> open();

  /// `GET /decisions/:id` — the decoded body.
  Future<Object?> one(String id);

  /// `POST /decisions/:id/answer` — the decoded body.
  Future<Object?> answer(String id, Map<String, Object?> body);

  /// `POST /decisions/:id/seen`.
  Future<void> seen(String id);
}

/// [DecisionApiDataSource] over the one HTTP client.
class HttpDecisionApiDataSource implements DecisionApiDataSource {
  const HttpDecisionApiDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Object?> open() => _api.get('/decisions', query: <String, Object?>{'status': 'open'});

  @override
  Future<Object?> one(String id) => _api.get('/decisions/${Uri.encodeComponent(id)}');

  @override
  Future<Object?> answer(String id, Map<String, Object?> body) =>
      _api.post('/decisions/${Uri.encodeComponent(id)}/answer', body: body);

  @override
  Future<void> seen(String id) async {
    await _api.post('/decisions/${Uri.encodeComponent(id)}/seen', body: const <String, Object?>{});
  }
}
