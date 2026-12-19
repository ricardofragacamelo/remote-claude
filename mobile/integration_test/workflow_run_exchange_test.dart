/// Plan 33, F5 — the exchange of runs in the real app, against the real backend (B-30).
///
/// The run is the smallest example of plan 32's suite, saved, turned on and run through the API
/// ([WorkflowsDoor]); the package imported is the `.run.yaml` of `scripts/workflow-run-fixtures.mjs`,
/// compiled in by the runner. The share sheet is played by the test ([KeepingSharer]) — the export,
/// the download and the folder are the real ones, over the real HTTP.
library;

import 'dart:io';
import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/misc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/features/diagnostics/diagnostics_providers.dart';
import 'package:remote_claude/features/diagnostics/domain/ports/sharer.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'support/e2e_environment.dart';
import 'support/side_menu_robot.dart';
import 'support/signed_in_app.dart';
import 'support/workflow_robot.dart';
import 'support/workflows_door.dart';

/// The system's share sheet, played by the test: what it was handed, read when it was handed.
class KeepingSharer implements Sharer {
  final Map<String, Uint8List> shared = <String, Uint8List>{};

  @override
  Future<ShareOutcome> shareFile({
    required String path,
    required String name,
    required String mimeType,
  }) async {
    shared[name] = await File(path).readAsBytes();
    return const Shared();
  }

  @override
  Future<ShareOutcome> shareText({required String text, required String subject}) async =>
      const Shared();

  @override
  Future<ShareOutcome> shareContent({
    required String content,
    required String name,
    required String mimeType,
  }) async => const Shared();
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final E2eScenario exchange = E2eScenario.named('mobile-workflow-run-exchange');
  final BuildConfig config = e2eConfig();

  /// Signed in, with the share sheet played by the test and no workflow before or after.
  Future<(SignedInApp, WorkflowsDoor, KeepingSharer)> signedIn(WidgetTester tester) async {
    final KeepingSharer sharer = KeepingSharer();
    final SignedInApp app = await anApprovedApp(
      tester,
      config,
      exchange,
      overrides: <Override>[sharerProvider.overrideWithValue(sharer)],
    );
    final WorkflowsDoor door = WorkflowsDoor(config, accessToken: app.accessToken);
    await door.forget();
    addTearDown(door.forget);
    return (app, door, sharer);
  }

  /// The runs screen, from the side menu, once it lists [name] — scrolled to it: the list builds only
  /// the rows near the screen, and an imported run keeps the date it started on, so it sorts below
  /// every run of the suite (plan 37, D-66).
  Future<void> theRuns(WidgetTester tester, AppLocalizations l10n, String name) async {
    await fromTheSideMenu(tester, l10n, l10n.workflowsMenuEntry);
    await toTheRuns(tester, l10n);
    final Finder rows = find.byType(ListTile);
    await pumpUntil(tester, () => rows.evaluate().isNotEmpty, what: () => 'the runs listed');
    final Finder list = find.ancestor(of: rows.first, matching: find.byType(Scrollable)).first;
    final Finder named = find.widgetWithText(ListTile, name);
    for (int drags = 0; named.evaluate().isEmpty && drags < 40; drags += 1) {
      await tester.drag(list, const Offset(0, -200));
      await tester.pump(const Duration(milliseconds: 100));
    }
    expect(named, findsWidgets, reason: '"$name" in the runs');
    // The first that says [name]: several runs of one example are the same row, the newest on top.
    await tester.ensureVisible(named.first);
    // The list may be there while the screen still slides in: a tap now lands where the row was
    // going to be. `pumpAndSettle` is not used — the socket keeps the screen from settling.
    await tester.pump(const Duration(seconds: 1));
  }

  /// The menu of sharing of the run on screen, once it loaded, [item] chosen: what leaves, said.
  Future<void> chosen(WidgetTester tester, AppLocalizations l10n, String item) async {
    final Finder menu = find.byTooltip(l10n.workflowRunShareMenu);
    await pumpUntil(tester, () => menu.evaluate().isNotEmpty, what: () => 'the panel of the run');
    await tapOnScreen(tester, menu);
    await pumpUntil(tester, () => find.text(item).evaluate().isNotEmpty, what: () => 'the menu');
    await tapOnScreen(tester, find.text(item).last);
    await pumpUntil(
      tester,
      () => find.text(l10n.workflowRunShareWarning).evaluate().isNotEmpty,
      what: () => 'what leaves, said first',
    );
  }

  /// The menu of sharing, [item] chosen, and what leaves accepted.
  Future<void> share(WidgetTester tester, AppLocalizations l10n, String item) async {
    await chosen(tester, l10n, item);
    await tapOnScreen(tester, find.text(l10n.workflowRunShareConfirm));
  }

  /// A run of the example, ended, opened on its panel from the list of runs.
  Future<(AppLocalizations, WorkflowsDoor, KeepingSharer, SavedWorkflow, String)> aRunOnItsPanel(
    WidgetTester tester,
  ) async {
    final (SignedInApp app, WorkflowsDoor door, KeepingSharer sharer) = await signedIn(tester);
    final AppLocalizations l10n = app.l10n;
    final SavedWorkflow workflow = await door.active(workflowExample(exchange.text('example')));
    final String runId = await door.start(workflow.id);
    await door.until(runId, 'succeeded');

    await theRuns(tester, l10n, workflow.name);
    await tapOnScreen(tester, find.widgetWithText(ListTile, workflow.name).first);
    return (l10n, door, sharer, workflow, runId);
  }

  testWidgets('${exchange.id} — a run shared as its report and its package, and the trail says so '
      '(S-151, S-153)', (WidgetTester tester) async {
    final (
      AppLocalizations l10n,
      WorkflowsDoor door,
      KeepingSharer sharer,
      SavedWorkflow workflow,
      String runId,
    ) = await aRunOnItsPanel(
      tester,
    );
    await share(tester, l10n, l10n.workflowRunShareReport);
    await pumpUntil(tester, () => sharer.shared.isNotEmpty, what: () => 'the report shared');
    await share(tester, l10n, l10n.workflowRunSharePackage);
    await pumpUntil(tester, () => sharer.shared.length == 2, what: () => 'the package shared');

    final String report = String.fromCharCodes(sharer.shared['workflow-run-$runId.md']!);
    expect(report, contains(workflow.name));
    expect(sharer.shared['workflow-run-$runId.zip']!.sublist(0, 2), <int>[0x50, 0x4b]);
    expect(await door.trailKinds('workflow.run.exported'), hasLength(2));
  });

  testWidgets('${exchange.id} — a run imported through the web, with its mark and no control '
      '(S-152)', (WidgetTester tester) async {
    final (SignedInApp app, WorkflowsDoor door, _) = await signedIn(tester);
    final AppLocalizations l10n = app.l10n;
    await door.importRun(compiledIn('workflow-run-alone')! as String);

    await theRuns(tester, l10n, exchange.text('imported'));
    expect(find.text(l10n.workflowRunImportedBadge), findsWidgets);
    await tapOnScreen(tester, find.widgetWithText(ListTile, exchange.text('imported')).first);
    await pumpUntil(
      tester,
      () => find.text(l10n.workflowRunImportedBadge).evaluate().isNotEmpty,
      what: () => 'the mark of the imported run',
    );
    expect(find.text(l10n.workflowControlPause), findsNothing);
    expect(find.text(l10n.workflowControlStop), findsNothing);
  });

  testWidgets(
    '${exchange.id} — a share declined before a byte leaves no word and nothing shared (S-154, D-45)',
    (WidgetTester tester) async {
      final (AppLocalizations l10n, _, KeepingSharer sharer, _, _) = await aRunOnItsPanel(tester);
      await chosen(tester, l10n, l10n.workflowRunSharePackage);
      await tapOnScreen(tester, find.text(l10n.workflowRunShareKeep));

      expect(sharer.shared, isEmpty);
      expect(find.text(l10n.workflowRunShareUnavailable), findsNothing);
    },
  );
}
