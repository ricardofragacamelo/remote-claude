/// The mail of the person's workflows and the webhooks they may call, as the email screen draws them
/// (plan 37, B-17). Named apart from the contract's payloads: the wire stops at the mapper. Pure Dart.
library;

import 'package:equatable/equatable.dart';

/// Whether this server sends mail, and where the person's mail goes — to them, and nobody else.
class MailStatus extends Equatable {
  const MailStatus({required this.configured, this.address, this.lastTestAt});

  /// Whether the server has a mail server to send through.
  final bool configured;

  /// The address the identity provider verified for the person — `null` before the server saw one.
  final String? address;

  /// When the person last sent a test email, in UTC — `null` for never.
  final DateTime? lastTestAt;

  @override
  List<Object?> get props => <Object?>[configured, address, lastTestAt];
}

/// One webhook the person's workflows may call — read-only: the allowlist file of the machine is
/// where it changes. Never a header's value: only the names reach the app.
class WebhookEntry extends Equatable {
  const WebhookEntry({
    required this.label,
    required this.origin,
    required this.pathPrefix,
    this.headers = const <String>[],
  });

  /// The name the installation gave it — its text, never translated.
  final String label;

  /// Scheme, host and port an address of it starts with.
  final String origin;

  /// The path an address of it has to be under.
  final String pathPrefix;

  /// The names of the fixed headers every call carries.
  final List<String> headers;

  @override
  List<Object?> get props => <Object?>[label, origin, pathPrefix, headers];
}
