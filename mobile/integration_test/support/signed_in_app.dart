/// The app signed in on this device, and the few gestures every flow of it starts with.
///
/// Shared by every test that drives the app through its screens: two copies of "sign in, approve
/// from the browser, buy time on the card" are two places for one flow to stop resembling the other.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/core/network/credentials_provider.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/device/device.dart';
import 'package:remote_claude/features/permission/permission.dart';
import 'package:remote_claude/features/session/domain/entities/conversation.dart';
import 'package:remote_claude/features/session/presentation/providers/live_session_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'e2e_environment.dart';
import 'session_robot.dart';

/// One signed-in app on this device, and the browser's side of the same account.
class SignedInApp {
  SignedInApp(this.container, this.l10n, this.browser);

  final ProviderContainer container;
  final AppLocalizations l10n;
  final BackendAsBrowser browser;

  RegisteredDevice get device => container.read(deviceControllerProvider).value!;

  /// The access token of this account — what a browser socket of the same person signs in with.
  String get accessToken => container.read(credentialsProvider).accessToken!;

  PermissionQueue queueOf(String sessionId) =>
      container.read(permissionQueueControllerProvider(sessionId));

  /// The conversation of [sessionId], as the app has it.
  Conversation conversationOf(String sessionId) =>
      container.read(liveSessionControllerProvider(sessionId)).conversation;

  /// The session screen of this app, driven by its semantics.
  SessionRobot robot(WidgetTester tester) => SessionRobot(tester, l10n);

  /// Ends [sessionId] once the test is over, from a browser of the same person.
  ///
  /// The stack runs ten sessions at most, and every suite shares it: a session a test leaves
  /// running is a slot the next one does not have.
  void endsAfterTheTest(BuildConfig config, String sessionId) => addTearDown(() async {
    final BrowserSocket closer = await BrowserSocket.open(config, accessToken);
    closer.attach(sessionId);
    await closer.closeSession(sessionId);
    await closer.close();
  });
}

/// Mounts the app, signs in, and waits for the installation to be registered and the socket up.
///
/// [overrides] replace one more edge, as [e2eContainer] says. A fresh secure store per test is a
/// fresh installation: every test starts from a phone the
/// backend has never seen, pending, and approves it only when the scenario says so.
Future<SignedInApp> signedInApp(
  WidgetTester tester,
  BuildConfig config,
  E2eScenario scenario, {
  List<Override> overrides = const <Override>[],
}) async {
  final ProviderContainer container = e2eContainer(config, scenario, overrides: overrides);
  disposedAfterTheTest(tester, container);

  await signedInOnThisDevice(tester, container);
  await pumpUntil(tester, () => container.read(wsClientProvider).status == ConnectionStatus.ready);

  return SignedInApp(
    container,
    await AppLocalizations.delegate.load(const Locale('en')),
    BackendAsBrowser(config, container.read(credentialsProvider).accessToken!, user: scenario.user),
  );
}

/// A browser of the same person — its socket — with every session it opens ended once the test
/// is over: attached first, so it is told each one closed.
Future<(BrowserSocket, List<String>)> aBrowserOf(BuildConfig config, SignedInApp app) async {
  final BrowserSocket browser = await BrowserSocket.open(config, app.accessToken);
  final List<String> opened = <String>[];

  addTearDown(() async {
    for (final String sessionId in opened) {
      browser.attach(sessionId);
      await browser.closeSession(sessionId);
    }
    await browser.close();
  });

  return (browser, opened);
}

/// Signed in and approved: a phone that may answer.
Future<SignedInApp> anApprovedApp(
  WidgetTester tester,
  BuildConfig config,
  E2eScenario scenario, {
  List<Override> overrides = const <Override>[],
}) async {
  final SignedInApp app = await signedInApp(tester, config, scenario, overrides: overrides);
  await approvedFromTheBrowser(tester, app);
  return app;
}

/// Approves this installation from the browser, and has the app read its status again.
Future<void> approvedFromTheBrowser(WidgetTester tester, SignedInApp app) async {
  await app.browser.approve(app.device.id);
  await app.container.read(deviceControllerProvider.notifier).recheck();
  await pumpUntil(tester, () => app.device.canDecide);
}

/// Waits for the app to say this phone was revoked, within [timeout].
///
/// The server closes the socket with 4401 at once, and the app asks where the phone stands. Either
/// answer explains it: the status is revoked, or the backend refuses to talk to a revoked phone at
/// all.
Future<void> toldItWasRevoked(
  WidgetTester tester,
  SignedInApp app, {
  Duration timeout = const Duration(seconds: 30),
}) async {
  final DateTime deadline = DateTime.now().add(timeout);
  Duration left() => deadline.difference(DateTime.now());

  await pumpUntil(
    tester,
    () =>
        !app.container.read(deviceControllerProvider).hasValue ||
        app.container.read(deviceControllerProvider).value?.status == DeviceStatus.revoked,
    timeout: left(),
  );
  await pumpUntil(
    tester,
    () =>
        find.text(app.l10n.deviceStatusRevokedTitle).evaluate().isNotEmpty ||
        find.text(app.l10n.authErrorDeviceRevoked).evaluate().isNotEmpty,
    timeout: left(),
  );
}

/// Scrolls [target] into view and taps it.
///
/// A card sits in a scrolling area above the conversation, and on a phone its lower buttons are
/// often below what that area shows. `pumpAndSettle` is not used to wait for the scroll: the
/// countdown ticks every second, so the screen never settles while a question is open.
Future<void> tapOnScreen(WidgetTester tester, Finder target) async {
  await tester.ensureVisible(target);
  await tester.pump(const Duration(milliseconds: 300));
  await tester.tap(target);
}

/// Buys time on the five-second deadline, through the card — the extension is part of the flow.
Future<void> extendedOnTheCard(
  WidgetTester tester,
  SignedInApp app,
  String sessionId,
  String requestId,
) async {
  await app.robot(tester).answer(app.l10n.permissionExtend);
  await pumpUntil(
    tester,
    () => app.queueOf(sessionId).cardOf(requestId)?.remainingExtensions != null,
  );
}

/// Waits for the question's card of [sessionId] in the conversation, buys time on it, and answers
/// with the request's id — the common first act of a turn that asks something and holds.
Future<String> cardRequestIdOnScreen(WidgetTester tester, SignedInApp app, String sessionId) async {
  final SessionRobot robot = app.robot(tester);
  await pumpUntil(tester, () => app.queueOf(sessionId).pending.isNotEmpty);
  await pumpUntil(tester, () => robot.cardInConversation.evaluate().isNotEmpty);
  final String requestId = app.queueOf(sessionId).pending.single.requestId;
  await extendedOnTheCard(tester, app, sessionId, requestId);

  return requestId;
}
