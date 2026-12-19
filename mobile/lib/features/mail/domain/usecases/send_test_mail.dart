/// Sending the person one test email. One use case, one thing it does.
library;

import 'package:remote_claude/features/mail/domain/repositories/mail_repository.dart';

/// How long the server makes the person wait between two tests (plan 37, B-07).
const int testMailIntervalSeconds = 30;

/// Asks the server to mail the person a test.
class SendTestMail {
  const SendTestMail(this._mail);

  final MailRepository _mail;

  Future<void> call() => _mail.sendTest();
}
