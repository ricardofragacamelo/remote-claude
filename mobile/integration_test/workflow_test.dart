/// Plan 32, F9 — the workflows in the real app, against the real backend (B-46).
///
/// The workflows are saved, turned on and — when the scenario is not about the start — started
/// through the API as a browser of the same person would ([WorkflowsDoor]), with the very texts of
/// the Playwright suite (`e2e/fixtures/workflows/`); what is under test is the phone: the list of
/// runs it follows live and a run followed to its end (S-229), a run paused and resumed from its
/// panel (S-230), a run started from the form of its inputs (S-231), and a workflow turned off and
/// the version that was active turned on again, while a newer one waits for the web (S-232, D-34).
///
/// None of them opens a session: the waits and the notices are the backend's own, so the scripted
/// agent is not in the way. Each test starts and ends with no workflow of the person — one left on
/// would start runs in the suites after it.
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'support/e2e_environment.dart';
import 'support/side_menu_robot.dart';
import 'support/signed_in_app.dart';
import 'support/workflows_door.dart';

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  final E2eScenario workflows = E2eScenario.named('mobile-workflows');
  final BuildConfig config = e2eConfig();

  /// A wait of the example is ten seconds, and a control takes effect at the end of the one in
  /// course: a run of two of them, paused in the middle, is well within this.
  const Duration aWholeRun = Duration(seconds: 90);

  /// Signed in and approved, with no workflow of the person before or after.
  Future<(SignedInApp, WorkflowsDoor)> withNoWorkflow(WidgetTester tester) async {
    final SignedInApp app = await anApprovedApp(tester, config, workflows);
    final WorkflowsDoor door = WorkflowsDoor(config, accessToken: app.accessToken);
    await door.forget();
    addTearDown(door.forget);
    return (app, door);
  }

  /// The workflows screen, from the side menu, once it shows [name].
  Future<void> theWorkflows(WidgetTester tester, AppLocalizations l10n, String name) async {
    await fromTheSideMenu(tester, l10n, l10n.workflowsMenuEntry);
    final Finder row = find.widgetWithText(ListTile, name);
    await pumpUntil(
      tester,
      () => row.evaluate().isNotEmpty,
      what: () => '"$name" on the workflows screen',
    );
  }

  /// The sheet of [name], opened from its row, once it offers what it read from the server.
  Future<void> theSheetOf(WidgetTester tester, String name, Finder offers) async {
    await tapOnScreen(tester, find.widgetWithText(ListTile, name).first);
    await pumpUntil(tester, () => offers.evaluate().isNotEmpty, what: () => 'the sheet of $name');
  }

  /// Taps [label] in the dialog that asks first, once the dialog says [title].
  Future<void> confirmed(WidgetTester tester, String title, String label) async {
    await pumpUntil(
      tester,
      () => find.text(title).evaluate().isNotEmpty,
      what: () => 'the question "$title"',
    );
    await tester.tap(find.descendant(of: find.byType(AlertDialog), matching: find.text(label)));
    await tester.pump(const Duration(milliseconds: 300));
  }

  /// The state of the run on its screen says [status] — the head, not a step of the timeline.
  Finder runSays(AppLocalizations l10n, String status) => find.descendant(
    of: find.widgetWithText(ListTile, l10n.workflowRunStatus),
    matching: find.text(status),
  );

  /// Pumps until the run on screen says [status].
  Future<void> runUntil(
    WidgetTester tester,
    AppLocalizations l10n,
    String status, {
    Duration timeout = const Duration(seconds: 30),
  }) => pumpUntil(
    tester,
    () => runSays(l10n, status).evaluate().isNotEmpty,
    timeout: timeout,
    what: () => 'the run saying "$status"',
  );

  /// One of the large buttons of the run's controls.
  Finder control(String label) => find.widgetWithText(FilledButton, label);

  /// Every entry of the timeline, each [steps] in order, ended as [status].
  void timelineEnded(AppLocalizations l10n, List<String> steps, String status) {
    for (final (int index, String step) in steps.indexed) {
      expect(find.text(l10n.workflowRunStep(index + 1, step, status)), findsOneWidget);
    }
  }

  testWidgets(
    '${workflows.id} — a run in course appears in the list of runs, and is followed to its end '
    '(S-229)',
    (WidgetTester tester) async {
      final (SignedInApp app, WorkflowsDoor door) = await withNoWorkflow(tester);
      final AppLocalizations l10n = app.l10n;
      final SavedWorkflow workflow = await door.active(workflowExample(workflows.text('followed')));

      await theWorkflows(tester, l10n, workflow.name);
      await tapOnScreen(tester, find.byTooltip(l10n.workflowsRunsAction));
      await pumpUntil(
        tester,
        () => find.text(l10n.workflowRunsTitle).evaluate().isNotEmpty,
        what: () => 'the runs screen',
      );

      // Started once the list is open: it comes in by the watch, at the top, in course.
      final String runId = await door.start(workflow.id);
      bool inCourse(String status) => find
          .ancestor(of: find.text(status), matching: find.widgetWithText(ListTile, workflow.name))
          .evaluate()
          .isNotEmpty;
      await pumpUntil(
        tester,
        () => inCourse(l10n.workflowRunStatusWaiting) || inCourse(l10n.workflowRunStatusRunning),
        what: () => 'the run of ${workflow.name} in course, in the list',
      );
      await tapOnScreen(tester, find.widgetWithText(ListTile, workflow.name).first);

      // Its panel, followed live until it ends — no step left in course.
      await pumpUntil(
        tester,
        () =>
            runSays(l10n, l10n.workflowRunStatusWaiting).evaluate().isNotEmpty ||
            runSays(l10n, l10n.workflowRunStatusRunning).evaluate().isNotEmpty,
        what: () => 'the run in course on its screen',
      );
      await runUntil(tester, l10n, l10n.workflowRunStatusSucceeded, timeout: aWholeRun);
      await pumpUntil(
        tester,
        () => find
            .text(l10n.workflowRunStep(3, 'tell', l10n.workflowStepStatusSucceeded))
            .evaluate()
            .isNotEmpty,
        what: () => 'the last step ended in the timeline',
      );
      timelineEnded(l10n, workflows.texts('followedSteps'), l10n.workflowStepStatusSucceeded);
      expect(control(l10n.workflowControlPause), findsNothing);
      expect((await door.run(runId))['status'], 'succeeded');

      // And the list says it ended too.
      await tester.pageBack();
      await pumpUntil(
        tester,
        () => inCourse(l10n.workflowRunStatusSucceeded),
        what: () => 'the run ended, in the list',
      );
    },
  );

  testWidgets('${workflows.id} — a run paused and resumed from its panel, each at its safe point '
      '(S-230)', (WidgetTester tester) async {
    final (SignedInApp app, WorkflowsDoor door) = await withNoWorkflow(tester);
    final AppLocalizations l10n = app.l10n;
    final SavedWorkflow workflow = await door.active(workflowExample(workflows.text('followed')));
    final String runId = await door.start(workflow.id);

    // Through the sheet of the workflow, to its last run.
    await theWorkflows(tester, l10n, workflow.name);
    final Finder lastRun = find.text(l10n.workflowsOpenLastRun);
    await theSheetOf(tester, workflow.name, lastRun);
    await tapOnScreen(tester, lastRun);
    await runUntil(tester, l10n, l10n.workflowRunStatusWaiting);

    // Asked during the first wait, the pause holds only at its end: meanwhile it can be taken back.
    await tapOnScreen(tester, control(l10n.workflowControlPause));
    await pumpUntil(
      tester,
      () => control(l10n.workflowControlResume).evaluate().isNotEmpty,
      what: () => 'the resume the pause asked for offers',
    );
    await runUntil(tester, l10n, l10n.workflowRunStatusPaused);
    expect(
      find.text(l10n.workflowRunStep(1, 'first', l10n.workflowStepStatusSucceeded)),
      findsOneWidget,
    );
    expect(find.textContaining('#2 '), findsNothing);

    // Resumed: the second wait starts — said live, and never undone by the read after the control
    // (D-80) — and the run goes on to its end.
    await tapOnScreen(tester, control(l10n.workflowControlResume));
    await pumpUntil(
      tester,
      () => find
          .text(l10n.workflowRunStep(2, 'second', l10n.workflowStepStatusWaiting))
          .evaluate()
          .isNotEmpty,
      what: () => 'the second wait in course',
    );
    await runUntil(tester, l10n, l10n.workflowRunStatusWaiting);
    expect(control(l10n.workflowControlPause), findsOneWidget);
    await runUntil(tester, l10n, l10n.workflowRunStatusSucceeded, timeout: aWholeRun);

    final Map<String, Object?> run = await door.run(runId);
    expect(run['status'], 'succeeded');
    expect(<Object?>[
      for (final Object? step in run['steps']! as List<Object?>)
        (step! as Map<String, Object?>)['step'],
    ], workflows.texts('followedSteps'));
  });

  testWidgets(
    '${workflows.id} — a run started from the form of its inputs, the required one refused while '
    'empty (S-231)',
    (WidgetTester tester) async {
      final (SignedInApp app, WorkflowsDoor door) = await withNoWorkflow(tester);
      final AppLocalizations l10n = app.l10n;
      final SavedWorkflow workflow = await door.active(workflowExample(workflows.text('byHand')));
      final String value = workflows.text('byHandValue');

      await theWorkflows(tester, l10n, workflow.name);
      final Finder run = find.text(l10n.workflowsRun);
      await theSheetOf(tester, workflow.name, run);
      await tapOnScreen(tester, run);

      // The form of the active version: one field, required.
      final Finder field = find.widgetWithText(
        TextFormField,
        l10n.workflowStartRequired(workflows.text('byHandLabel')),
      );
      await pumpUntil(
        tester,
        () => field.evaluate().isNotEmpty,
        what: () => 'the form of ${workflow.name}',
      );
      expect(find.text(l10n.workflowStartTitle(workflow.name)), findsOneWidget);

      // Empty, the server refuses it, and the field says why.
      await tapOnScreen(tester, find.text(l10n.workflowStartConfirm).last);
      await pumpUntil(
        tester,
        () => find.text(l10n.workflowRuleRequired).evaluate().isNotEmpty,
        what: () => 'the required field refused',
      );
      expect(await door.runsOf(workflow.id), isEmpty);

      // Filled, the run starts and its screen takes the form's place.
      await tester.enterText(field, value);
      await tester.pump();
      await tapOnScreen(tester, find.text(l10n.workflowStartConfirm).last);
      await runUntil(tester, l10n, l10n.workflowRunStatusSucceeded, timeout: aWholeRun);
      expect(field, findsNothing);
      expect(
        find.text(l10n.workflowRunStep(1, 'tell', l10n.workflowStepStatusSucceeded)),
        findsOneWidget,
      );

      final List<String> runs = await door.runsOf(workflow.id);
      expect(runs, hasLength(1));
      expect((await door.run(runs.single))['inputs'], <String, Object?>{
        workflows.text('byHandInput'): value,
      });
    },
  );

  testWidgets(
    '${workflows.id} — a workflow turned off, and the version that was active turned on again '
    'while a newer one waits for the web (S-232, D-34)',
    (WidgetTester tester) async {
      final (SignedInApp app, WorkflowsDoor door) = await withNoWorkflow(tester);
      final AppLocalizations l10n = app.l10n;
      final String text = workflowExample(workflows.text('onAndOff'));
      final List<String> newer = workflows.texts('newerText');
      final SavedWorkflow workflow = await door.active(text);
      await door.saveVersion(workflow.id, text.replaceAll(newer.first, newer.last), read: 1);

      bool rowSays(String state) => find
          .ancestor(of: find.text(state), matching: find.widgetWithText(ListTile, workflow.name))
          .evaluate()
          .isNotEmpty;

      // Version 1 runs; version 2 waits for its review, on the web.
      await theWorkflows(tester, l10n, workflow.name);
      expect(rowSays(l10n.workflowsStatePending(2)), isTrue);
      final Finder turnOff = find.text(l10n.workflowsDeactivate);
      await theSheetOf(tester, workflow.name, turnOff);
      expect(find.text(l10n.workflowsReviewOnWeb), findsOneWidget);
      await tapOnScreen(tester, turnOff);
      await confirmed(
        tester,
        l10n.workflowsDeactivateTitle(workflow.name),
        l10n.workflowsDeactivate,
      );
      await pumpUntil(
        tester,
        () => rowSays(l10n.workflowsStateInactive),
        what: () => '${workflow.name} off, on its row',
      );
      expect((await door.detail(workflow.id))['active'], isNull);

      // Off, the sheet offers the version that ran — never the one nobody reviewed — and sends the
      // newer one to the web.
      final Finder again = find.text(l10n.workflowsReactivate(1));
      await theSheetOf(tester, workflow.name, again);
      expect(find.text(l10n.workflowsReactivate(2)), findsNothing);
      expect(find.text(l10n.workflowsRun), findsNothing);
      expect(find.text(l10n.workflowsReviewOnWeb), findsOneWidget);
      await tapOnScreen(tester, again);
      await confirmed(
        tester,
        l10n.workflowsReactivateTitle(workflow.name),
        l10n.workflowsReactivateConfirm,
      );
      await pumpUntil(
        tester,
        () => rowSays(l10n.workflowsStatePending(2)),
        what: () => '${workflow.name} on again, on its row',
      );

      final Map<String, Object?> detail = await door.detail(workflow.id);
      expect((detail['active']! as Map<String, Object?>)['version'], 1);
      expect((detail['latest']! as Map<String, Object?>)['head'], containsPair('number', 2));
    },
  );
}
