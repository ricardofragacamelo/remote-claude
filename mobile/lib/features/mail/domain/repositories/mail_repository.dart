/// What the email screen needs to read from, and ask of, the outside world (plan 37, B-17).
library;

import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';

/// The mail of the person, and the webhooks they may call.
abstract interface class MailRepository {
  /// Whether the server sends mail, and to which address.
  ///
  /// @throws [Failure] never an exception of the transport
  Future<MailStatus> status();

  /// Asks the server to send one test email to the person — taken, not yet delivered.
  ///
  /// @throws [Failure] `RATE_LIMITED` within 30 s of the last one, `MAIL_NO_ADDRESS` before the
  ///   server knows the address, `SERVICE_UNAVAILABLE` without a mail server or when it refused
  Future<void> sendTest();

  /// The webhooks the person's workflows may call — none when no entry names them.
  ///
  /// @throws [Failure] never an exception of the transport
  Future<List<WebhookEntry>> webhooks();
}
