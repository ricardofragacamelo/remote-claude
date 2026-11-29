/// S-62 — the walking skeleton, in the real app, against the real backend.
///
/// The same scenario the web suite runs (`e2e/specs/vertical-slice.spec.ts`), read from the same
/// file in `e2e/scenarios/`: two ends proving one behaviour. Where the expectations are written
/// twice they drift, and the divergence then turns up in production rather than in a test.
///
/// ```
/// a real credential from the local realm
///  → the app's own socket opens and the handshake is authenticated
///  → the button sends diag.ping
///  → diag.pong comes back with a seq, from PostgreSQL and through the gateway
///  → the widget renders it, translated
/// ```
///
/// It runs under `flutter test integration_test`, driven by `scripts/run-e2e-local.mjs`: that is
/// what allocates the ports, brings the stack up and compiles the addresses in. Run on its own it
/// stops immediately, saying which command to use.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/core/device/device_identity_provider.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/core/network/ws_client_provider.dart';
import 'package:remote_claude/features/auth/presentation/providers/auth_controller.dart';
import 'package:remote_claude/features/session/presentation/widgets/pong_list.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'support/e2e_environment.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final BuildConfig config = e2eConfig();
  final E2eScenario scenario = E2eScenario.named('vertical-ping');

  testWidgets('${scenario.id} — ${scenario.title}', (WidgetTester tester) async {
    final ProviderContainer container = e2eContainer(config, scenario);
    disposedAfterTheTest(tester, container);
    await container.read(deviceIdentityProvider).ensure();

    final AppLocalizations l10n = await AppLocalizations.delegate.load(const Locale('en'));

    await mountApp(tester, container);

    // Nobody is signed in on a fresh install: the router sends the visitor to the sign-in screen
    // rather than flashing the session screen at them.
    expect(find.text(l10n.authSignInAction), findsOneWidget);

    await container.read(authControllerProvider.notifier).signIn();
    await tester.pumpAndSettle();

    // `main.dart` opens the socket once the app starts; the test does the same, after the
    // credential exists — the handshake is what needs it.
    container.read(wsClientProvider).connect();

    // The round trip lives with the checks since the folders home took its place (plan 10, D-27),
    // and the checks of this phone are reached from "Logs and diagnostics" since plan 18 (D-08):
    // from the home, the health, its "This phone", the diagnostics, and from there the ping — the
    // way a person gets to it.
    await pumpUntil(tester, () => find.byTooltip(l10n.diagnosticsNavLabel).evaluate().isNotEmpty);
    await tester.tap(find.byTooltip(l10n.diagnosticsNavLabel));
    // The report first: until it lands, the checks it adds would push the panel away again.
    await pumpUntil(
      tester,
      () => find.text(l10n.diagnosticsHealthCheckAgain).evaluate().isNotEmpty,
    );
    // Below the checks: the list builds what is near the screen, so it is scrolled to first — and
    // again, for as long as the checks still landing push it back out of what the list built.
    final Finder thisPhone = find.text(l10n.diagnosticsDeviceOpenDiagnostics);
    final Finder ping = find.byTooltip(l10n.sessionPingTitle);
    await _openedFromTheList(tester, thisPhone, ping);
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip(l10n.sessionPingTitle));
    await pumpUntil(tester, () => find.text(l10n.sessionPingAction).evaluate().isNotEmpty);

    await pumpUntil(
      tester,
      () => container.read(connectionStatusProvider).value == ConnectionStatus.ready,
    );

    // One tap per expected round trip. Each one is a command over the socket, a row in
    // PostgreSQL, and an event numbered by the hub — and what is asserted is the number the hub
    // assigned, rendered on screen, which nothing but the server could have produced.
    final List<int> counts = scenario.integers('pingCounts');
    final int firstSeq = scenario.integer('firstSeq');

    for (int index = 0; index < counts.length; index += 1) {
      await tester.tap(find.text(l10n.sessionPingAction));
      await pumpUntil(
        tester,
        () => find.text(l10n.sessionPingSequence(firstSeq + index)).evaluate().isNotEmpty,
      );
    }

    // The count the entity incremented is the one the screen shows: the second ping landed on the
    // session the first one opened, rather than starting a new one.
    // Counted inside the list of round trips: the screen carries other cards — the one that says
    // what this installation may do, among them.
    expect(
      find.descendant(of: find.byType(PongList), matching: find.byType(Card)),
      findsNWidgets(counts.length),
    );
    expect(find.textContaining(RegExp('^Session ')), findsOneWidget);
  });
}

/// Taps [target] in the scrolling list until [arrived] is on screen.
///
/// The list builds only what is near the screen, and the checks still landing above [target] push
/// it out again: scrolled to and tapped in one go, it can be gone by the tap. So it is scrolled to,
/// looked for again right before the tap, and tapped once more only if nothing opened.
Future<void> _openedFromTheList(WidgetTester tester, Finder target, Finder arrived) async {
  final DateTime deadline = DateTime.now().add(const Duration(seconds: 30));

  while (arrived.evaluate().isEmpty) {
    if (DateTime.now().isAfter(deadline)) {
      fail('$target never opened what shows $arrived within 30s');
    }

    if (target.evaluate().isEmpty) {
      await tester.drag(find.byType(Scrollable).first, const Offset(0, -300));
      await tester.pump(const Duration(milliseconds: 300));
      continue;
    }

    await tester.ensureVisible(target);
    await tester.pump(const Duration(milliseconds: 300));
    if (target.evaluate().isEmpty) {
      continue;
    }
    await tester.tap(target, warnIfMissed: false);
    // What the tap opens takes a transition to show: waited for, so a slow one is not tapped twice.
    for (int frame = 0; frame < 100 && arrived.evaluate().isEmpty; frame += 1) {
      await tester.pump(const Duration(milliseconds: 50));
    }
  }
}
