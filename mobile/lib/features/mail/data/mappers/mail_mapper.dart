/// Reads the mail and webhook bodies as the app's entities — the generated types are the wire, kept
/// out of the domain. A body that is not one is `null`, which the repository turns into a failure.
library;

import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/core/network/wire_body.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';

/// `GET /mail/status` as the state of the mail.
MailStatus? mailStatusFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.MailStatusPayload status = wire.MailStatusPayload.fromJson(json);
  final String? lastTest = status.lastTestAt;
  return MailStatus(
    configured: status.configured,
    address: status.address,
    lastTestAt: lastTest == null ? null : DateTime.tryParse(lastTest)?.toUtc(),
  );
});

/// `GET /webhooks/allowlist` as the entries — only the names of their headers, as the wire has them.
List<WebhookEntry>? webhooksFrom(Object? body) => readBody(body, (Map<String, Object?> json) {
  final wire.WebhookAllowlistPayload list = wire.WebhookAllowlistPayload.fromJson(json);
  return <WebhookEntry>[
    for (final wire.WebhookAllowlistEntry entry in list.entries)
      WebhookEntry(
        label: entry.label,
        origin: entry.origin,
        pathPrefix: entry.pathPrefix,
        headers: entry.headers,
      ),
  ];
});
