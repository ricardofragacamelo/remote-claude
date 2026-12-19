/// The email screen's state (plan 37, B-17): the state of the mail and the webhooks, each read on
/// its own, and the test email — held while it goes, then for the wait the server asks (S-102).
library;

import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/domain/usecases/send_test_mail.dart';
import 'package:remote_claude/features/mail/mail_providers.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'mail_controller.g.dart';

/// A failed read is said with "try again", never retried behind the person's back.
Duration? _neverRetry(int retryCount, Object error) => null;

/// The state of the mail.
@Riverpod(retry: _neverRetry)
Future<MailStatus> mailStatus(Ref ref) => ref.watch(readMailStatusProvider)();

/// The webhooks the person may call.
@Riverpod(retry: _neverRetry)
Future<List<WebhookEntry>> webhookAllowlist(Ref ref) => ref.watch(listWebhooksProvider)();

/// Where the test email stands.
class MailTest extends Equatable {
  const MailTest({
    this.sending = false,
    this.wait = 0,
    this.sentTo,
    this.rateLimited = false,
    this.failure,
  });

  /// It is on its way.
  final bool sending;

  /// The seconds before another may go — `0` when one may.
  final int wait;

  /// The address the server took the last one to — `null` before one was taken.
  final String? sentTo;

  /// The server said to wait: [wait] is its count.
  final bool rateLimited;

  /// Why the server refused the last one.
  final Failure? failure;

  /// Whether the button sends.
  bool get canSend => !sending && wait == 0;

  @override
  List<Object?> get props => <Object?>[sending, wait, sentTo, rateLimited, failure];
}

/// The test email: one at a time, then the wait — 30 s after one taken, the server's after a
/// `RATE_LIMITED`. A refusal is decided by its `code`, never by its status.
@riverpod
class MailTestController extends _$MailTestController {
  Timer? _tick;

  @override
  MailTest build() {
    ref.onDispose(() => _tick?.cancel());
    return const MailTest();
  }

  /// Sends one, unless one is on its way or the wait is not over.
  Future<void> send() async {
    if (!state.canSend) {
      return;
    }
    final String address = ref.read(mailStatusProvider).value?.address ?? '';
    state = const MailTest(sending: true);
    try {
      await ref.read(sendTestMailProvider)();
      if (!ref.mounted) {
        return;
      }
      state = MailTest(sentTo: address, wait: testMailIntervalSeconds);
      // "Last test" moves on.
      ref.invalidate(mailStatusProvider);
    } on Object catch (error) {
      if (!ref.mounted) {
        return;
      }
      state = _refused(asFailure(error));
    }
    _countDown();
  }

  MailTest _refused(Failure failure) => failure.code == 'RATE_LIMITED'
      ? MailTest(rateLimited: true, wait: _retryAfter(failure))
      : MailTest(failure: failure);

  /// The wait the server asked for — the usual one when it named none.
  int _retryAfter(Failure failure) {
    final int? seconds = int.tryParse(failure.params['retryAfterSeconds'] ?? '');
    return seconds == null || seconds <= 0 ? testMailIntervalSeconds : seconds;
  }

  void _countDown() {
    _tick?.cancel();
    if (state.wait > 0) {
      _tick = Timer.periodic(const Duration(seconds: 1), (Timer _) => _second());
    }
  }

  /// One second less; at none, the button sends again and the word about waiting goes.
  void _second() {
    final int left = state.wait - 1;
    if (left > 0) {
      state = MailTest(sentTo: state.sentTo, rateLimited: state.rateLimited, wait: left);
      return;
    }
    _tick?.cancel();
    state = MailTest(sentTo: state.sentTo);
  }
}
