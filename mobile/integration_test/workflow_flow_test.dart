/// Plan 36, F6 — the flow of a run on the phone, against the real backend (B-32).
///
/// The run the web draws, drawn on the phone with the same nodes and the same states (S-157); its
/// failed node tapped and its remediation applied from the phone, the run going on — what the web
/// then says of it (S-158). The run waits for a condition that never holds and fails at its timeout:
/// no session, so the scripted agent is not in the way.
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:remote_claude/core/config/app_config.dart';
import 'package:remote_claude/features/workflow_flow/workflow_flow.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import 'support/e2e_environment.dart';
import 'support/side_menu_robot.dart';
import 'support/signed_in_app.dart';
import 'support/workflow_robot.dart';
import 'support/workflows_door.dart';

/// What both ends read of this scenario.
final E2eScenario flow = E2eScenario.named('mobile-workflow-flow');

/// The node drawn for [id] on the flow of a run.
Finder node(String id) => find.descendant(
  of: find.byType(RunFlowPage),
  matching: find.byKey(ValueKey<String>('flow-node-$id')),
);

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();
  final BuildConfig config = e2eConfig();

  /// Signed in and approved, a failed run of the example on its flow, with no workflow before or
  /// after: the run, the door and the app.
  Future<(SignedInApp, WorkflowsDoor, String)> aFailedRunOnItsFlow(WidgetTester tester) async {
    final SignedInApp app = await anApprovedApp(tester, config, flow);
    final AppLocalizations l10n = app.l10n;
    final WorkflowsDoor door = WorkflowsDoor(config, accessToken: app.accessToken);
    await door.forget();
    addTearDown(door.forget);
    final SavedWorkflow workflow = await door.active(workflowExample(flow.text('example')));
    final String runId = await door.start(workflow.id);
    await door.until(runId, 'failed');

    await fromTheSideMenu(tester, l10n, l10n.workflowsMenuEntry);
    await toTheRuns(tester, l10n);
    final Finder row = find.widgetWithText(ListTile, workflow.name);
    await pumpUntil(tester, () => row.evaluate().isNotEmpty, what: () => 'the run in the list');
    await tapOnScreen(tester, row.first);
    await runUntil(tester, l10n, l10n.workflowRunStatusFailed);
    await tapOnScreen(tester, find.byTooltip(l10n.workflowFlowOpen));
    await pumpUntil(
      tester,
      () => node(flow.text('failing')).evaluate().isNotEmpty,
      what: () => 'the flow of the run',
    );
    return (app, door, runId);
  }

  testWidgets(
    '${flow.id} — the run the web draws, with the same nodes and the same states (S-157)',
    (WidgetTester tester) async {
      final (SignedInApp app, WorkflowsDoor door, String runId) = await aFailedRunOnItsFlow(tester);
      final Map<String, Object?> drawn = await door.graph(runId);
      final List<Object?> states = drawn['states']! as List<Object?>;

      for (final Object? each in states) {
        final Map<String, Object?> state = each! as Map<String, Object?>;
        expect(node(state['node']! as String), findsOneWidget, reason: '${state['node']}');
      }
      final SemanticsHandle semantics = tester.ensureSemantics();
      await tester.pump();
      expect(
        tester.getSemantics(node(flow.text('failing'))).label,
        contains(app.l10n.workflowFlowStateFailed),
      );
      semantics.dispose();
    },
  );

  testWidgets(
    '${flow.id} — the failed node tapped and its remediation applied from the phone (S-158)',
    (WidgetTester tester) async {
      final (SignedInApp app, WorkflowsDoor door, String runId) = await aFailedRunOnItsFlow(tester);
      final AppLocalizations l10n = app.l10n;

      await tapOnScreen(tester, node(flow.text('failing')));
      final Finder retry = find.widgetWithText(FilledButton, l10n.workflowRemediationRetry);
      await pumpUntil(tester, () => retry.evaluate().isNotEmpty, what: () => 'the remediations');
      await tapOnScreen(tester, retry.first);

      // Applied from the phone, the run goes on: what the web reads of it.
      Map<String, Object?> run = await door.run(runId);
      for (int tries = 0; tries < 40 && (run['remediations']! as List<Object?>).isEmpty; tries++) {
        await tester.pump(const Duration(milliseconds: 250));
        run = await door.run(runId);
      }
      final List<Object?> remediations = run['remediations']! as List<Object?>;
      expect(remediations, hasLength(1));
      expect((remediations.single! as Map<String, Object?>)['action'], 'retry');
      expect((remediations.single! as Map<String, Object?>)['from'], 'mobile');
      final List<Object?> steps = run['steps']! as List<Object?>;
      expect(steps.length, greaterThan(1), reason: 'the step ran again');
    },
  );
}
