/// The mail and webhook endpoints of the backend (plan 37, B-07, B-08).
library;

import 'package:remote_claude/core/network/api_client.dart';

/// What the repository needs from the backend. Each answers the decoded body.
abstract interface class MailApiDataSource {
  /// `GET /mail/status`.
  Future<Object?> status();

  /// `POST /mail/test` — `202`, with no body. The language of the mail travels in
  /// `Accept-Language`, as on every request of the app.
  Future<Object?> sendTest();

  /// `GET /webhooks/allowlist`.
  Future<Object?> webhooks();
}

/// [MailApiDataSource] over the one HTTP client — which logs each request and answer.
class HttpMailApiDataSource implements MailApiDataSource {
  const HttpMailApiDataSource(this._api);

  final ApiClient _api;

  @override
  Future<Object?> status() => _api.get('/mail/status');

  @override
  Future<Object?> sendTest() => _api.post('/mail/test');

  @override
  Future<Object?> webhooks() => _api.get('/webhooks/allowlist');
}
