/// Plan 18, F5 — logs and health in the app, through the user's door: B-42 (S-147, S-157).
///
/// The app against the running stack: the operator reaches Logs by the app's own navigation, follows
/// the backend's log live over the app's real socket — the `diag.logs.*` contract, not a double —,
/// sees the line of an action of theirs arrive, opens the chain of its trace and hands the export to
/// the share sheet; somebody who does not operate sees why, in place of the list. And the health: a
/// dependency the scripted backend makes answer as gone puts its item in `fail`, translated, with the
/// others as they were, and the round trip is measured from the screen.
///
/// One edge is the test's: the system's share sheet. A chooser over the app stops it drawing, and no
/// widget test can press the operating system's buttons — so the channel's far side is answered here,
/// the way `devices_test.dart` hands the push channel its arrival: everything from the button to the
/// channel, the file written for the receiver included, is the shipped code (D-63).
library;

import 'dart:io';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/features/diagnostics/data/engines/channel_sharer.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/health_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/round_trip_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_item_tile.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/log_row_tile.dart';

import 'support/diagnostics_door.dart';
import 'support/e2e_environment.dart';
import 'support/side_menu_robot.dart';
import 'support/signed_in_app.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final BuildConfig config = e2eConfig();
  final E2eScenario operator = E2eScenario.named('mobile-diagnostics');
  final E2eScenario notOperator = E2eScenario.named('mobile-diagnostics-not-operator');

  /// The health, by the entry of the folders home.
  Future<void> openHealth(WidgetTester tester, SignedInApp app) async {
    await fromTheSideMenu(tester, app.l10n, app.l10n.diagnosticsNavLabel);
    await pumpUntil(
      tester,
      () => find.text(app.l10n.diagnosticsHealthPurpose).evaluate().isNotEmpty,
      what: () => 'the health screen opening from the folders home',
    );
  }

  /// Logs, beside the health.
  Future<void> openLogs(WidgetTester tester, SignedInApp app) async {
    await openHealth(tester, app);
    await tester.tap(find.byTooltip(app.l10n.diagnosticsNavLogs));
    await pumpUntil(
      tester,
      () => find.text(app.l10n.diagnosticsLogsTitle).evaluate().isNotEmpty,
      what: () => 'the logs screen opening from the health',
    );
  }

  testWidgets(
    '${operator.id} — the operator follows the log, sees an action arrive, opens its chain and '
    'shares the export',
    (WidgetTester tester) async {
      final List<MethodCall> shared = <MethodCall>[];
      const MethodChannel share = MethodChannel(shareChannelName);
      tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(share, (
        MethodCall call,
      ) async {
        shared.add(call);
        return 'shared';
      });
      addTearDown(
        () => tester.binding.defaultBinaryMessenger.setMockMethodCallHandler(share, null),
      );

      final SignedInApp app = await signedInApp(tester, config, operator);
      await openLogs(tester, app);

      // Only the lines of this test's own action: its tag, searched for.
      final String tag = 's147-${DateTime.now().microsecondsSinceEpoch}';
      await tester.tap(find.byTooltip(app.l10n.diagnosticsLogsFilters));
      await tester.pumpAndSettle();
      await tester.enterText(find.widgetWithText(TextField, app.l10n.diagnosticsLogsTerms), tag);
      await tester.tap(find.text(app.l10n.diagnosticsLogsApplyFilters));
      await pumpUntil(
        tester,
        () => find.text(app.l10n.diagnosticsLogsEmptyTitle).evaluate().isNotEmpty,
      );

      // Following live, over the app's own socket.
      await tester.tap(find.byTooltip(app.l10n.diagnosticsLogsFollow));
      await pumpUntil(
        tester,
        () => find.text(app.l10n.diagnosticsLogsTailLive).evaluate().isNotEmpty,
        what: () => 'the follow going live',
      );

      // The action: a folder outside the allowlist, asked for by the same person — refused.
      final (int status, String? _) = await app.browser.openFolder(
        '${operator.text('refusedFolderPrefix')}-$tag',
      );
      expect(status, greaterThanOrEqualTo(400));

      // Its line arrives, with no reload.
      await pumpUntil(
        tester,
        () => find.byType(LogLineTile).evaluate().isNotEmpty,
        what: () => 'the line of the action arriving by the follow',
      );

      // Opened, and its chain: the edge it came in by, from the request on.
      await tester.tap(find.byType(LogLineTile).first);
      await pumpUntil(
        tester,
        () => find.text(app.l10n.diagnosticsLogsMenuOpenTrace).evaluate().isNotEmpty,
      );
      await tapOnScreen(tester, find.text(app.l10n.diagnosticsLogsMenuOpenTrace).first);
      await pumpUntil(
        tester,
        () => find.text(app.l10n.diagnosticsTraceBars).evaluate().isNotEmpty,
        what: () => 'the chain of the trace',
      );
      expect(find.text(app.l10n.diagnosticsTraceTitle), findsOneWidget);
      expect(find.text('http.request'), findsWidgets);
      expect(find.text(app.l10n.diagnosticsTraceLayerEdge), findsOneWidget);

      // Back on the list, the export goes to the share sheet as a file of the lines.
      // The chain is stacked over the logs, which are over the health: its own "back" is the topmost.
      await tester.tap(find.byTooltip(const DefaultMaterialLocalizations().backButtonTooltip).last);
      // The chain gone from the tree is the way back finished: a tap during it lands on the chain.
      await pumpUntil(
        tester,
        () => find.text(app.l10n.diagnosticsTraceBars).evaluate().isEmpty,
        what: () => 'the chain closing',
      );
      await tester.tap(find.byTooltip(app.l10n.diagnosticsLogsExport));
      await pumpUntil(
        tester,
        () => shared.isNotEmpty,
        what: () => 'the export reaching the share sheet',
      );

      final MethodCall call = shared.single;
      final Map<Object?, Object?> arguments = call.arguments! as Map<Object?, Object?>;
      expect(call.method, 'file');
      expect(arguments['type'], operator.text('exportMimeType'));
      expect(arguments['name'], matches(RegExp(operator.text('exportNamePattern'))));
      expect(File(arguments['path']! as String).readAsStringSync(), contains(tag));
    },
  );

  testWidgets('${notOperator.id} — somebody who does not operate sees why, in place of the list', (
    WidgetTester tester,
  ) async {
    final SignedInApp app = await signedInApp(tester, config, notOperator);
    await openLogs(tester, app);

    await pumpUntil(
      tester,
      () => find.text(app.l10n.diagnosticsLogsNotOperatorTitle).evaluate().isNotEmpty,
      what: () => 'the explanation for somebody who does not operate',
    );
    expect(find.byTooltip(app.l10n.diagnosticsLogsFollow), findsNothing);
    expect(find.byTooltip(app.l10n.diagnosticsLogsExport), findsNothing);
    expect(find.byType(LogLineTile), findsNothing);
  });

  testWidgets(
    '${operator.id} — a check failing on the backend fails in the app, translated, the others '
    'intact; and the round trip',
    (WidgetTester tester) async {
      final DiagnosticsDoor door = DiagnosticsDoor(config);
      addTearDown(() => door.failing(const <String>[]));
      final String failed = operator.text('item');

      final SignedInApp app = await signedInApp(tester, config, operator);
      await openHealth(tester, app);
      HealthReport? report() => app.container.read(healthControllerProvider).report;
      HealthStatus? statusOf(String id) =>
          report()?.items.where((HealthItem item) => item.id == id).firstOrNull?.status;
      await pumpUntil(tester, () => report() != null, what: () => 'the first report');
      final Map<String, HealthStatus?> baseline = <String, HealthStatus?>{
        for (final String id in operator.texts('faultables')) id: statusOf(id),
      };
      expect(baseline[failed], isNot(HealthStatus.fail));

      await door.failing(<String>[operator.text('fault')]);
      await tapOnScreen(tester, find.text(app.l10n.diagnosticsHealthCheckAgain));
      await pumpUntil(
        tester,
        () => statusOf(failed) == HealthStatus.fail,
        what: () => 'the item of the dependency gone failing (it is ${statusOf(failed)})',
      );

      // The item says so, translated: the state, what is wrong, and what to do.
      final Finder tile = find.byWidgetPredicate(
        (Widget widget) => widget is HealthItemTile && widget.item.id == failed,
      );
      await tester.ensureVisible(tile);
      await tester.pump();
      Finder inTile(String text) => find.descendant(of: tile, matching: find.text(text));
      expect(inTile(app.l10n.diagnosticsCheckTitleDatabase), findsOneWidget);
      expect(inTile(app.l10n.diagnosticsHealthStatusFail), findsOneWidget);
      expect(inTile(app.l10n.diagnosticsReasonDatabaseUnreachable), findsOneWidget);
      expect(inTile(app.l10n.diagnosticsHealthWhatToDo), findsOneWidget);
      expect(inTile(app.l10n.diagnosticsFixDatabaseUnreachable), findsOneWidget);

      // The other dependencies, as they were.
      for (final String id in baseline.keys.where((String id) => id != failed)) {
        expect(statusOf(id), baseline[id], reason: '$id while $failed is gone');
      }

      // The round trip, measured from the screen.
      await door.failing(const <String>[]);
      // Below the checks: the list builds what is near the screen, so it is scrolled to first.
      final Finder ping = find.text(app.l10n.diagnosticsPingAction);
      await tester.scrollUntilVisible(ping, 300, scrollable: find.byType(Scrollable).first);
      await tapOnScreen(tester, ping);
      await pumpUntil(
        tester,
        () => app.container
            .read(roundTripControllerProvider)
            .trips
            .any((RoundTrip trip) => trip.took != null),
        what: () => 'the pong of the round trip',
      );
      final Duration took = app.container
          .read(roundTripControllerProvider)
          .trips
          .firstWhere((RoundTrip trip) => trip.took != null)
          .took!;
      expect(
        find.text(app.l10n.diagnosticsPingRoundTrip('${took.inMilliseconds}')),
        findsOneWidget,
      );
    },
  );
}
