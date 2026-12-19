/// The test email's state (plan 37, B-17, S-102): one at a time; taken, it waits 30 s and the
/// state of the mail is read again; a `RATE_LIMITED` waits what the server asked — or the usual 30
/// s when it named none; any other refusal is said by its key. Decided by the code, never the status.
library;

import 'dart:async';

import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/mail_providers.dart';
import 'package:remote_claude/features/mail/presentation/providers/mail_controller.dart';

import '../../../support/fakes/fake_mail_repository.dart';

void main() {
  late FakeMailRepository repo;
  late ProviderContainer container;

  setUp(() {
    repo = FakeMailRepository();
    container = ProviderContainer(
      overrides: <Override>[mailRepositoryProvider.overrideWithValue(repo)],
    );
    addTearDown(container.dispose);
  });

  MailTestController controller() => container.read(mailTestControllerProvider.notifier);
  MailTest state() => container.read(mailTestControllerProvider);

  test('reads the state of the mail and the webhooks through their use cases', () async {
    expect(await container.read(mailStatusProvider.future), repo.mail);
    expect(await container.read(webhookAllowlistProvider.future), repo.entries);
  });

  test('a failed read is not retried behind the person', () async {
    repo.statusFailure = const NetworkFailure(traceId: 't');
    final ProviderSubscription<AsyncValue<MailStatus>> sub = container.listen(
      mailStatusProvider,
      (AsyncValue<MailStatus>? _, AsyncValue<MailStatus> _) {},
    );
    addTearDown(sub.close);
    await expectLater(container.read(mailStatusProvider.future), throwsA(isA<NetworkFailure>()));
    await Future<void>.delayed(const Duration(milliseconds: 10));
    expect(repo.statusReads, 1);
  });

  test('taken: the address it went to, the wait, and the state read again', () async {
    final ProviderSubscription<MailTest> sub = container.listen(
      mailTestControllerProvider,
      (MailTest? _, MailTest _) {},
    );
    addTearDown(sub.close);
    await container.read(mailStatusProvider.future);
    final int reads = repo.statusReads;

    await controller().send();

    expect(state(), const MailTest(sentTo: 'ana@example.com', wait: 30));
    expect(state().canSend, isFalse);
    await container.read(mailStatusProvider.future);
    expect(repo.statusReads, reads + 1);

    // Held while it waits: a second tap sends nothing.
    await controller().send();
    expect(repo.tests, 1);
  });

  test('one on its way holds the button', () async {
    final ProviderSubscription<MailTest> sub = container.listen(
      mailTestControllerProvider,
      (MailTest? _, MailTest _) {},
    );
    addTearDown(sub.close);
    repo.testGate = Completer<void>();

    final Future<void> first = controller().send();
    expect(state().sending, isTrue);
    expect(state().canSend, isFalse);
    await controller().send();
    repo.testGate!.complete();
    await first;

    expect(repo.tests, 1);
  });

  test('RATE_LIMITED waits what the server asked; with none, the usual 30 s', () async {
    final ProviderSubscription<MailTest> sub = container.listen(
      mailTestControllerProvider,
      (MailTest? _, MailTest _) {},
    );
    addTearDown(sub.close);
    repo.testFailure = aMailRefusal(
      'RATE_LIMITED',
      'common.error.rateLimited',
      params: <String, String>{'retryAfterSeconds': '12'},
    );

    await controller().send();

    expect(state(), const MailTest(rateLimited: true, wait: 12));
  });

  test('RATE_LIMITED with no wait it can read waits the usual 30 s', () async {
    final ProviderSubscription<MailTest> sub = container.listen(
      mailTestControllerProvider,
      (MailTest? _, MailTest _) {},
    );
    addTearDown(sub.close);
    repo.testFailure = aMailRefusal('RATE_LIMITED', 'common.error.rateLimited');

    await controller().send();

    expect(state(), const MailTest(rateLimited: true, wait: 30));
  });

  test('any other refusal is kept to be said, and the button sends again', () async {
    final ProviderSubscription<MailTest> sub = container.listen(
      mailTestControllerProvider,
      (MailTest? _, MailTest _) {},
    );
    addTearDown(sub.close);
    final Failure refusal = aMailRefusal('MAIL_NO_ADDRESS', 'mail.error.noAddress');
    repo.testFailure = refusal;

    await controller().send();

    expect(state(), MailTest(failure: refusal));
    expect(state().canSend, isTrue);
  });
}
