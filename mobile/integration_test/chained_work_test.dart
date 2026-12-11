/// Plan 34, F9 — the chained work on the phone, against the real backend (B-39).
///
/// A model run from its form on the phone, batch after batch, followed to its end (S-221); a batch
/// failing until a remediation applied from the phone fixes it, kept as applied from the phone —
/// what the web says of it (S-222); a failed batch skipped from its own controls, after the
/// confirmation (S-223); and a run stopped from the phone, what was done kept (S-224).
///
/// The agent is the scripted one, replaying recordings of the real one: the tags ride on what the
/// person types — the labels of the batches, the guidance — and the verification of the project
/// prints the one of the diagnosis (plan 34, D-92). The project is not a repository here: the app
/// cannot run `git` on the machine, and a run in a folder that is none works the same, with no
/// commit (S-109).
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'support/chained_project.dart';
import 'support/e2e_environment.dart';
import 'support/side_menu_robot.dart';
import 'support/signed_in_app.dart';
import 'support/workflow_robot.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final E2eScenario chained = E2eScenario.named('mobile-chained');
  final BuildConfig config = e2eConfig();

  /// A run of a few batches, a diagnosis included, ends well within this.
  const Duration aWholeRun = Duration(seconds: 90);

  /// Runs "Implement in batches" in [project] from its form, with [batches]: the run, once its
  /// screen took the form's place.
  Future<String> runBatches(
    WidgetTester tester,
    SignedInApp app,
    ChainedProject project,
    List<String> batches,
  ) async {
    final AppLocalizations l10n = app.l10n;
    await fromTheSideMenu(tester, l10n, l10n.workflowTemplatesMenuEntry);
    final Finder model = find.text(l10n.workflowTemplateBatchesTitle);
    await pumpUntil(tester, () => model.evaluate().isNotEmpty, what: () => 'the models');
    await tapOnScreen(tester, model);
    await tester.pumpAndSettle();

    // The folders the form offers are the tabs open: the project's came in from the browser.
    await tapOnScreen(tester, find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    final Finder folder = find.text(project.path);
    await pumpUntil(tester, () => folder.evaluate().isNotEmpty, what: () => 'the project offered');
    await tester.tap(folder.last);
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const ValueKey<String>('template-spec-')),
      chained.text('spec'),
    );
    for (final String batch in batches) {
      await tester.enterText(find.byKey(const ValueKey<String>('template-list-add')), batch);
      await tapOnScreen(tester, find.byTooltip(l10n.workflowListAdd));
      await tester.pumpAndSettle();
    }
    await tester.enterText(
      find.byKey(const ValueKey<String>('template-input-verify')),
      chained.text('verify'),
    );
    await tester.enterText(
      find.byKey(const ValueKey<String>('template-budget')),
      chained.text('budget'),
    );
    for (final (int index, String batch) in batches.indexed) {
      expect(find.text(l10n.workflowListItemNumbered(index + 1, batch)), findsOneWidget);
    }
    await tapOnScreen(tester, find.text(l10n.workflowRunFormRun));

    await pumpUntil(
      tester,
      () => find.widgetWithText(ListTile, l10n.workflowRunStatus).evaluate().isNotEmpty,
      what: () => 'the screen of the run',
    );
    return (await project.newestRun())['id']! as String;
  }

  /// A run whose second batch fails until somebody does something: the run, failed, on its screen.
  Future<String> failedRun(WidgetTester tester, SignedInApp app, ChainedProject project) async {
    final String runId = await runBatches(tester, app, project, chained.texts('failing'));
    await project.settled(runId, 'failed');
    await runUntil(tester, app.l10n, app.l10n.workflowRunStatusFailed, timeout: aWholeRun);
    return runId;
  }

  /// The scrolling of the screen of the run.
  Finder runScroll() =>
      find.descendant(of: find.byType(ListView).first, matching: find.byType(Scrollable)).first;

  /// Scrolls the screen of the run down to [target] — built only once it is near — and taps it.
  Future<void> reachAndTap(WidgetTester tester, Finder target) async {
    await tester.scrollUntilVisible(target, 200, scrollable: runScroll());
    await tapOnScreen(tester, target);
  }

  /// Back to the head of the screen of the run, where its state is said.
  Future<void> backToTheHead(WidgetTester tester, AppLocalizations l10n) async {
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.widgetWithText(ListTile, l10n.workflowRunStatus),
      -200,
      scrollable: runScroll(),
    );
  }

  /// Taps [label] in the dialog that asks first.
  Future<void> confirmed(WidgetTester tester, String label) async {
    final Finder button = find.descendant(of: find.byType(AlertDialog), matching: find.text(label));
    await pumpUntil(tester, () => button.evaluate().isNotEmpty, what: () => 'the question');
    await tester.tap(button);
    await tester.pump(const Duration(milliseconds: 300));
  }

  testWidgets(
    '${chained.id} — a model run from its form on the phone, batch after batch, followed to its '
    'end (S-221)',
    (WidgetTester tester) async {
      final SignedInApp app = await anApprovedApp(tester, config, chained);
      final ChainedProject project = await ChainedProject.make(
        app,
        config,
        name: 'followed',
        answer: '42',
      );

      final String runId = await runBatches(tester, app, project, chained.texts('passing'));
      await runUntil(tester, app.l10n, app.l10n.workflowRunStatusSucceeded, timeout: aWholeRun);

      final Map<String, Object?> run = await project.run(runId);
      expect(batchStatuses(run), <String>['done', 'done', 'done']);
      expect(run['status'], 'succeeded');
      for (final String batch in chained.texts('passing')) {
        expect(find.widgetWithText(ExpansionTile, batch), findsOneWidget);
      }
    },
  );

  testWidgets(
    '${chained.id} — a failed batch fixed by a remediation from the phone, kept as applied from '
    'it (S-222)',
    (WidgetTester tester) async {
      final SignedInApp app = await anApprovedApp(tester, config, chained);
      final AppLocalizations l10n = app.l10n;
      final ChainedProject project = await ChainedProject.make(app, config, name: 'remedied');
      final String runId = await failedRun(tester, app, project);

      await reachAndTap(
        tester,
        find.widgetWithText(FilledButton, l10n.workflowRemediationRetryWithGuidance),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).last, chained.text('guidance'));
      await tester.tap(find.text(l10n.workflowRemedyApply));
      await tester.pump(const Duration(milliseconds: 300));

      final Map<String, Object?> run = await project.settled(runId, 'succeeded');
      await backToTheHead(tester, l10n);
      await runUntil(tester, l10n, l10n.workflowRunStatusSucceeded, timeout: aWholeRun);
      expect(batchStatuses(run), <String>['done', 'done']);
      final List<Object?> remediations = run['remediations']! as List<Object?>;
      expect(remediations.last, containsPair('action', 'retryWithGuidance'));
      // What the web reads to say "applied from the phone".
      expect(remediations.last, containsPair('from', 'mobile'));
    },
  );

  testWidgets(
    '${chained.id} — a failed batch skipped from its controls, after the confirmation (S-223)',
    (WidgetTester tester) async {
      final SignedInApp app = await anApprovedApp(tester, config, chained);
      final AppLocalizations l10n = app.l10n;
      final ChainedProject project = await ChainedProject.make(app, config, name: 'skipped');
      final String runId = await failedRun(tester, app, project);
      final String failing = chained.texts('failing').last;

      await tapOnScreen(tester, find.widgetWithText(ExpansionTile, failing));
      await tester.pumpAndSettle();
      await tapOnScreen(tester, find.text(l10n.workflowItemControlSkip).first);
      await pumpUntil(
        tester,
        () => find.text(l10n.workflowItemSkipTitle(failing)).evaluate().isNotEmpty,
        what: () => 'the skip asked first',
      );
      expect((await project.run(runId))['status'], 'failed');
      await confirmed(tester, l10n.workflowItemControlSkip);

      final Map<String, Object?> run = await project.settled(runId, 'succeeded');
      expect(batchStatuses(run), <String>['done', 'skipped']);
      final List<Object?> remediations = run['remediations']! as List<Object?>;
      expect(remediations.last, containsPair('from', 'mobile'));
    },
  );

  testWidgets('${chained.id} — a run stopped from the phone, what was done kept (S-224)', (
    WidgetTester tester,
  ) async {
    final SignedInApp app = await anApprovedApp(tester, config, chained);
    final AppLocalizations l10n = app.l10n;
    final ChainedProject project = await ChainedProject.make(app, config, name: 'stopped');
    final String runId = await failedRun(tester, app, project);

    await reachAndTap(tester, find.widgetWithText(FilledButton, l10n.workflowRemediationStop));
    await confirmed(tester, l10n.workflowControlStop);

    final Map<String, Object?> run = await project.settled(runId, 'stopped');
    await backToTheHead(tester, l10n);
    await runUntil(tester, l10n, l10n.workflowRunStatusStopped, timeout: aWholeRun);
    expect(batchStatuses(run).first, 'done');
    final Map<String, Object?> first =
        (run['items']! as List<Object?>).first! as Map<String, Object?>;
    expect((first['handoff']! as Map<String, Object?>)['remaining'], <Object?>[
      'routes',
      'screens',
    ]);
  });
}
