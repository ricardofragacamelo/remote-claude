/// The email screen (plan 37, B-17, S-102): the state of the mail on and off, the address — or why
/// there is none —, the last test; the test taken, then held 30 s with its count; a `429` holding
/// the button for the wait the server asked; a `409` and a `503` said in the server's words; and the
/// webhooks, read-only, with the names of their headers and never a value — each part in its four
/// states, in both languages.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/side_menu.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/features/mail/domain/entities/mail_settings.dart';
import 'package:remote_claude/features/mail/mail.dart';
import 'package:remote_claude/features/mail/mail_providers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/fakes/fake_mail_repository.dart';
import '../../../support/pump_app.dart';

void main() {
  late AppLocalizations l10n;
  late FakeMailRepository repo;

  setUpAll(() async => l10n = await englishCatalogue());
  setUp(() => repo = FakeMailRepository());

  Future<void> pump(WidgetTester tester, {Locale locale = const Locale('en')}) async {
    await tester.pumpApp(
      const MailPage(),
      overrides: <Override>[mailRepositoryProvider.overrideWithValue(repo)],
      locale: locale,
    );
    await tester.pumpAndSettle();
  }

  const ValueKey<String> sendKey = ValueKey<String>('mail-test-send');

  FilledButton sendButton(WidgetTester tester) => tester.widget<FilledButton>(find.byKey(sendKey));

  Finder inResult(String text) => find.descendant(
    of: find.byKey(const ValueKey<String>('mail-test-result')),
    matching: find.text(text),
  );

  Future<void> tapSend(WidgetTester tester) async {
    await tester.ensureVisible(find.byKey(sendKey));
    await tester.tap(find.byKey(sendKey));
    await tester.pump();
    await tester.pump();
  }

  group('the state of the mail', () {
    testWidgets('on: the address it goes to, the only destination, and the last test', (
      WidgetTester tester,
    ) async {
      await pump(tester);

      expect(find.text(l10n.mailScreenTitle), findsOneWidget);
      expect(find.text(l10n.mailSettingsStateLabel), findsOneWidget);
      expect(find.text(l10n.mailSettingsOn), findsOneWidget);
      expect(find.text(l10n.mailSettingsOnHelp), findsOneWidget);
      expect(find.text('ana@example.com'), findsOneWidget);
      expect(find.text(l10n.mailSettingsOnlyDestination), findsOneWidget);
      final BuildContext context = tester.element(find.byType(MailPage));
      expect(find.text(dateAndTime(context, DateTime.utc(2026, 12, 18, 9, 30))), findsOneWidget);
      expect(find.text(l10n.mailSettingsTestSend), findsOneWidget);
      expect(sendButton(tester).onPressed, isNotNull);
    });

    testWidgets('off, no address, never tested: each says why, and the test is held', (
      WidgetTester tester,
    ) async {
      repo.mail = const MailStatus(configured: false);
      await pump(tester);

      expect(find.text(l10n.mailSettingsOff), findsOneWidget);
      expect(find.text(l10n.mailSettingsMissingServer), findsOneWidget);
      expect(find.text(l10n.mailSettingsNoAddress), findsOneWidget);
      expect(find.text(l10n.mailSettingsMissingAddress), findsOneWidget);
      expect(find.text(l10n.mailSettingsNeverTested), findsOneWidget);
      expect(sendButton(tester).onPressed, isNull);
    });

    testWidgets('the help of a fact opens in a sheet; the help of the screen says all', (
      WidgetTester tester,
    ) async {
      await pump(tester);

      await tester.tap(find.byTooltip(l10n.mailSettingsStateLabel));
      await tester.pumpAndSettle();
      expect(find.text(l10n.mailSettingsStateTip), findsOneWidget);
      await tester.tapAt(const Offset(10, 10));
      await tester.pumpAndSettle();

      await tester.tap(find.byTooltip(l10n.mailSettingsHelpOpen));
      await tester.pumpAndSettle();
      expect(find.textContaining(l10n.mailSettingsHelpWhat), findsOneWidget);
      expect(find.textContaining(l10n.webhookSettingsHelpNotRecorded), findsOneWidget);
    });

    testWidgets('loading, then a failure with a way out that reads again', (
      WidgetTester tester,
    ) async {
      repo.statusFailure = const NetworkFailure(traceId: 'trace-m');
      await tester.pumpApp(
        const MailPage(),
        overrides: <Override>[mailRepositoryProvider.overrideWithValue(repo)],
        pumpOnce: false,
      );
      expect(find.text(l10n.mailSettingsLoading), findsOneWidget);
      await tester.pumpAndSettle();

      expect(find.textContaining('trace-m'), findsOneWidget);
      repo.statusFailure = null;
      await tester.tap(find.text(l10n.commonActionRetry).first);
      await tester.pumpAndSettle();
      expect(find.text(l10n.mailSettingsOn), findsOneWidget);
    });
  });

  group('S-102 · the test email', () {
    testWidgets('taken: said with the address, the state read again, held 30 s with the count', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      final int reads = repo.statusReads;

      await tapSend(tester);

      expect(repo.tests, 1);
      expect(inResult(l10n.mailSettingsTestSent('ana@example.com')), findsOneWidget);
      expect(find.text(l10n.mailSettingsTestWait('30')), findsOneWidget);
      expect(sendButton(tester).onPressed, isNull);
      await tester.pumpAndSettle();
      expect(repo.statusReads, reads + 1);

      await tester.pump(const Duration(seconds: 1));
      expect(find.text(l10n.mailSettingsTestWait('29')), findsOneWidget);
      await tester.pump(const Duration(seconds: 29));
      expect(find.text(l10n.mailSettingsTestSend), findsOneWidget);
      expect(sendButton(tester).onPressed, isNotNull);
      expect(inResult(l10n.mailSettingsTestSent('ana@example.com')), findsOneWidget);
    });

    testWidgets('on its way, the button says so and is held', (WidgetTester tester) async {
      await pump(tester);
      repo.testGate = Completer<void>();

      await tapSend(tester);
      expect(find.text(l10n.mailSettingsTestSending), findsOneWidget);
      expect(sendButton(tester).onPressed, isNull);

      repo.testGate!.complete();
      await tester.pump();
      await tester.pump();
      expect(find.text(l10n.mailSettingsTestWait('30')), findsOneWidget);
      await tester.pump(const Duration(seconds: 30));
    });

    testWidgets('429: the button held for the wait the server asked, counting down', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      repo.testFailure = aMailRefusal(
        'RATE_LIMITED',
        'common.error.rateLimited',
        params: <String, String>{'retryAfterSeconds': '3'},
      );

      await tapSend(tester);

      expect(inResult(l10n.mailSettingsTestRateLimited('3')), findsOneWidget);
      expect(find.text(l10n.mailSettingsTestWait('3')), findsOneWidget);
      expect(sendButton(tester).onPressed, isNull);

      await tester.pump(const Duration(seconds: 1));
      expect(inResult(l10n.mailSettingsTestRateLimited('2')), findsOneWidget);
      await tester.pump(const Duration(seconds: 2));
      expect(sendButton(tester).onPressed, isNotNull);
      expect(find.text(l10n.mailSettingsTestSend), findsOneWidget);
      expect(inResult(l10n.mailSettingsTestRateLimited('1')), findsNothing);
    });

    testWidgets('409 no address and 503 not configured are said in the server words', (
      WidgetTester tester,
    ) async {
      await pump(tester);

      repo.testFailure = aMailRefusal('MAIL_NO_ADDRESS', 'mail.error.noAddress');
      await tapSend(tester);
      expect(inResult(l10n.mailErrorNoAddress), findsOneWidget);
      expect(sendButton(tester).onPressed, isNotNull);

      repo.testFailure = aMailRefusal('SERVICE_UNAVAILABLE', 'mail.error.notConfigured');
      await tapSend(tester);
      expect(inResult(l10n.mailErrorNotConfigured), findsOneWidget);

      repo.testFailure = aMailRefusal(
        'SERVICE_UNAVAILABLE',
        'mail.error.sendFailed',
        params: <String, String>{'outcome': 'timeout'},
      );
      await tapSend(tester);
      expect(inResult(l10n.mailErrorSendFailed('timeout')), findsOneWidget);
    });
  });

  group('the webhooks', () {
    // Tall enough for the whole screen: the list is under the mail.
    setUp(() {
      final TestFlutterView view =
          TestWidgetsFlutterBinding.instance.platformDispatcher.views.first;
      view
        ..physicalSize = const Size(800, 3000)
        ..devicePixelRatio = 1;
      addTearDown(view.reset);
    });

    testWidgets('each entry with its name, origin, prefix and header names; read-only', (
      WidgetTester tester,
    ) async {
      repo.entries = const <WebhookEntry>[
        WebhookEntry(
          label: 'CI',
          origin: 'https://ci.example.com',
          pathPrefix: '/hooks/',
          headers: <String>['Authorization', 'X-Team'],
        ),
        WebhookEntry(label: 'Chat', origin: 'https://chat.example.com', pathPrefix: '/in/'),
      ];
      await pump(tester);

      expect(find.text(l10n.webhookSettingsReadOnly), findsOneWidget);
      expect(find.text(l10n.webhookSettingsSource), findsOneWidget);
      expect(
        find.text('${l10n.webhookSettingsCaption} · ${l10n.webhookSettingsCount(2)}'),
        findsOneWidget,
      );
      expect(find.text('CI'), findsOneWidget);
      expect(find.text('https://ci.example.com'), findsOneWidget);
      expect(find.text('/hooks/'), findsOneWidget);
      expect(find.text('Authorization, X-Team'), findsOneWidget);
      expect(
        find.descendant(
          of: find.byKey(const ValueKey<String>('webhook-1')),
          matching: find.text(l10n.webhookSettingsNoHeaders),
        ),
        findsOneWidget,
      );
    });

    testWidgets('none for the person: the empty state says who adds one', (
      WidgetTester tester,
    ) async {
      repo.entries = const <WebhookEntry>[];
      await pump(tester);

      expect(find.text(l10n.webhookSettingsEmpty), findsOneWidget);
      expect(find.byKey(const ValueKey<String>('webhooks-list')), findsNothing);
    });

    testWidgets('a failure of the list leaves the mail on screen, and reads again', (
      WidgetTester tester,
    ) async {
      repo.webhooksFailure = const NetworkFailure(traceId: 'trace-w');
      await pump(tester);

      expect(find.text(l10n.mailSettingsOn), findsOneWidget);
      repo.webhooksFailure = null;
      await tester.tap(find.text(l10n.commonActionRetry));
      await tester.pumpAndSettle();
      expect(repo.webhookReads, 2);
    });
  });

  testWidgets('the entry of the side menu opens the screen by its route', (
    WidgetTester tester,
  ) async {
    await tester.pumpRouted(<RouteBase>[
      GoRoute(
        path: '/',
        builder: (BuildContext _, GoRouterState _) => Scaffold(
          drawer: SideMenu(children: <Widget>[MailMenuItem(key: UniqueKey())]),
          body: const SideMenuButton(),
        ),
      ),
      GoRoute(path: mailRoute, builder: (BuildContext _, GoRouterState _) => const Text('mail')),
    ]);
    await tester.tap(find.byTooltip(l10n.appMenuOpen));
    await tester.pumpAndSettle();
    await tester.tap(find.text(l10n.mailScreenTitle));
    await tester.pumpAndSettle();

    expect(find.text('mail'), findsOneWidget);
  });

  testWidgets('Portuguese, from the same catalogue as the web', (WidgetTester tester) async {
    final AppLocalizations pt = await AppLocalizations.delegate.load(const Locale('pt'));
    await pump(tester, locale: const Locale('pt'));

    expect(find.text(pt.mailScreenTitle), findsOneWidget);
    expect(find.text('Ligado'), findsOneWidget);
    expect(find.text('Enviar email de teste'), findsOneWidget);
  });
}
