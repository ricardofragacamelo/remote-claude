/// Listing the webhooks the person's workflows may call. One use case, one thing it does.
library;

import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/domain/repositories/mail_repository.dart';

/// The entries of the allowlist that name the person.
class ListWebhooks {
  const ListWebhooks(this._mail);

  final MailRepository _mail;

  Future<List<WebhookEntry>> call() => _mail.webhooks();
}
