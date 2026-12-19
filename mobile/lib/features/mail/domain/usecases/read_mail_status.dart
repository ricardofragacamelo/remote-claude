/// Reading whether the server sends mail, and where the person's mail goes. One use case, one thing
/// it does.
library;

import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/domain/repositories/mail_repository.dart';

/// The state of the mail, as the server has it now.
class ReadMailStatus {
  const ReadMailStatus(this._mail);

  final MailRepository _mail;

  Future<MailStatus> call() => _mail.status();
}
