/// A mail repository a test drives: what each read answers or throws, and how many tests it was
/// asked to send (plan 37, B-17).
library;

import 'dart:async';

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/domain/repositories/mail_repository.dart';

/// A refusal of the server, as the client turns it into a failure.
ServerFailure aMailRefusal(
  String code,
  String messageKey, {
  Map<String, String> params = const <String, String>{},
}) => ServerFailure(code: code, messageKey: messageKey, traceId: 'trace-mail', params: params);

/// Answers what the test set, and records what it was asked.
class FakeMailRepository implements MailRepository {
  MailStatus mail = MailStatus(
    configured: true,
    address: 'ana@example.com',
    lastTestAt: DateTime.utc(2026, 12, 18, 9, 30),
  );

  /// What the next status read throws, when set.
  Failure? statusFailure;

  List<WebhookEntry> entries = const <WebhookEntry>[
    WebhookEntry(
      label: 'CI',
      origin: 'https://ci.example.com',
      pathPrefix: '/hooks/',
      headers: <String>['Authorization', 'X-Team'],
    ),
  ];

  /// What the next webhook read throws, when set.
  Failure? webhooksFailure;

  /// What the next test throws, when set — cleared once thrown.
  Failure? testFailure;

  /// Holds the test until completed, when set.
  Completer<void>? testGate;

  int statusReads = 0;
  int webhookReads = 0;
  int tests = 0;

  @override
  Future<MailStatus> status() async {
    statusReads++;
    final Failure? failure = statusFailure;
    if (failure != null) {
      throw failure;
    }
    return mail;
  }

  @override
  Future<void> sendTest() async {
    tests++;
    await testGate?.future;
    final Failure? failure = testFailure;
    testFailure = null;
    if (failure != null) {
      throw failure;
    }
  }

  @override
  Future<List<WebhookEntry>> webhooks() async {
    webhookReads++;
    final Failure? failure = webhooksFailure;
    if (failure != null) {
      throw failure;
    }
    return entries;
  }
}
