/// The node tapped (plan 36, B-29): its executions as the run's record has them (S-142), the
/// remediations of its open error as large buttons — the destructive ones asked first (S-143) —,
/// "edit and resume" left to the web (S-144), and the `409` of a remediation another screen applied
/// first, said with what, from where and when (S-145).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/widgets/confirm_dialog.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_node_sheet.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/flow.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/flow_world.dart';
import '../../../support/pump_app.dart';

const String _flow = '/workflows/runs/run-1/flow';

void main() {
  late AppLocalizations l10n;
  late FlowWorld world;

  setUpAll(() async => l10n = await englishCatalogue());

  setUp(() {
    world = FlowWorld();
    world.runs.runById['run-1'] = aRun(status: RunStatus.failed, steps: flowSteps);
  });

  Future<void> open(WidgetTester tester, String node, {bool settle = true}) async {
    // Tall enough for the whole sheet at once.
    tester.view.physicalSize = const Size(900, 2400);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.reset);
    await world.pump(tester, _flow);
    await tester.tap(flowNode(node));
    if (settle) {
      await tester.pumpAndSettle();
    } else {
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 400));
    }
  }

  Finder inSheet(Finder finder) =>
      find.descendant(of: find.byType(FlowNodeSheet), matching: finder);
  Finder inDialog(String text) =>
      find.descendant(of: find.byType(ConfirmDialog), matching: find.text(text));
  String stepLine(RunStep step) =>
      l10n.workflowRunStep(step.seq, step.step, stepStatusText(l10n, step.status));

  group('S-142 · the executions of the node', () {
    testWidgets('a node in a batch: its entries of the batch drawn, as the timeline has them', (
      WidgetTester tester,
    ) async {
      await open(tester, 'fix');
      expect(inSheet(find.text('fix')), findsOneWidget);
      expect(
        inSheet(find.text('${l10n.workflowFlowKindSession} · ${l10n.workflowFlowStateFailed}')),
        findsOneWidget,
      );
      expect(inSheet(find.text(stepLine(flowSteps[4]))), findsOneWidget);
      expect(inSheet(find.text(stepLine(flowSteps[3]))), findsNothing);
    });

    testWidgets('a node visited twice lists both; one opened shows what it said', (
      WidgetTester tester,
    ) async {
      await open(tester, 'review');
      expect(inSheet(find.text(stepLine(flowSteps[1]))), findsOneWidget);
      expect(inSheet(find.text(stepLine(flowSteps[2]))), findsOneWidget);
      await tester.tap(inSheet(find.text(stepLine(flowSteps[2]))));
      await tester.pumpAndSettle();
      expect(inSheet(find.text('still needs work')), findsOneWidget);
      // No error waits on it: nothing to remedy.
      expect(inSheet(find.text(l10n.workflowFlowRemediations)), findsNothing);
    });

    testWidgets('a node that never ran says so', (WidgetTester tester) async {
      await open(tester, r'$end');
      expect(inSheet(find.text(l10n.workflowFlowNoExecutions)), findsOneWidget);
    });

    testWidgets('a node the server said nothing of is named by its kind alone', (
      WidgetTester tester,
    ) async {
      await open(tester, r'$missing:ghost');
      expect(inSheet(find.text('ghost')), findsOneWidget);
      expect(inSheet(find.text(l10n.workflowFlowKindMissing)), findsOneWidget);
    });

    testWidgets('the record that cannot be read says why; while on its way, it says so', (
      WidgetTester tester,
    ) async {
      final Completer<void> gate = Completer<void>();
      world.runs.gate = gate;
      await open(tester, 'fix', settle: false);
      expect(inSheet(find.text(l10n.workflowRunLoading)), findsOneWidget);

      world.runs.readFailure = const NetworkFailure(traceId: 't');
      gate.complete();
      await tester.pumpAndSettle();
      await tester.tapAt(const Offset(10, 10));
      await tester.pumpAndSettle();
      await tester.tap(flowNode('fix'));
      await tester.pumpAndSettle();
      expect(inSheet(find.byType(ListTile)), findsNothing);
      expect(inSheet(find.text(l10n.workflowFlowExecutions)), findsOneWidget);
      expect(inSheet(find.textContaining(l10n.commonErrorOffline)), findsOneWidget);
    });
  });

  group('S-143 · the remediations', () {
    testWidgets('one that is not destructive applies at once, and the flow is read again', (
      WidgetTester tester,
    ) async {
      await open(tester, 'fix');
      final int reads = world.flows.reads.length;
      await tester.tap(inSheet(find.text(l10n.workflowRemediationRetry)));
      await tester.pumpAndSettle();
      expect(find.byType(ConfirmDialog), findsNothing);
      expect(world.runs.calls, <String>['remedy run-1 5 retry']);
      expect(world.flows.reads.length, greaterThan(reads));
      // As a large button.
      expect(
        tester
            .getSize(inSheet(find.widgetWithText(FilledButton, l10n.workflowRemediationRetry)))
            .height,
        greaterThanOrEqualTo(56),
      );
    });

    for (final String action in <String>['stop', 'skipItem']) {
      testWidgets('"$action" asks first: kept, nothing leaves; confirmed, it applies', (
        WidgetTester tester,
      ) async {
        await open(tester, 'fix');
        final String name = remediationText(l10n, action);
        await tester.tap(inSheet(find.text(name)));
        await tester.pumpAndSettle();
        expect(find.text(l10n.workflowFlowConfirmTitle(name)), findsOneWidget);
        expect(find.text(consequenceText(l10n, action)!), findsOneWidget);
        await tester.tap(inDialog(l10n.workflowRemedyCancel));
        await tester.pumpAndSettle();
        expect(world.runs.calls, isEmpty);

        await tester.tap(inSheet(find.text(name)));
        await tester.pumpAndSettle();
        await tester.tap(inDialog(name));
        await tester.pumpAndSettle();
        expect(world.runs.calls, <String>['remedy run-1 5 $action']);
      });
    }

    testWidgets('guidance is written first, from the diagnosis\'s; let go, nothing leaves', (
      WidgetTester tester,
    ) async {
      await open(tester, 'fix');
      await tester.tap(inSheet(find.text(l10n.workflowRemediationRetryWithGuidance)));
      await tester.pumpAndSettle();
      expect(find.widgetWithText(TextField, 'import the helper'), findsOneWidget);
      await tester.tap(find.text(l10n.workflowRemedyCancel));
      await tester.pumpAndSettle();
      expect(world.runs.calls, isEmpty);

      await tester.tap(inSheet(find.text(l10n.workflowRemediationRetryWithGuidance)));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowRemedyApply));
      await tester.pumpAndSettle();
      expect(world.runs.calls, <String>['remedy run-1 5 retryWithGuidance import the helper']);
    });

    testWidgets('a rule is drafted from the command it refused', (WidgetTester tester) async {
      world.runs.runById['run-1'] = aRun(
        status: RunStatus.failed,
        steps: const <RunStep>[
          RunStep(
            seq: 5,
            step: 'fix',
            status: StepStatus.failed,
            itemIndex: 1,
            error: RunError(
              kind: 'permissionDenied',
              params: <String, String>{'command': 'npm test'},
              remediations: <String>['grantRuleAndRetry'],
              open: true,
            ),
          ),
        ],
      );
      world.flows.flow = aRunFlow(
        errors: const <FlowError>[
          FlowError(seq: 5, node: 'fix', item: 1, remediations: <String>['grantRuleAndRetry']),
        ],
      );
      await open(tester, 'fix');
      expect(inSheet(find.text(l10n.workflowRunErrorPermissionDenied)), findsOneWidget);
      await tester.tap(inSheet(find.text(l10n.workflowRemediationGrantRule)));
      await tester.pumpAndSettle();
      await tester.tap(find.text(l10n.workflowRemedyApply));
      await tester.pumpAndSettle();
      expect(world.runs.calls, <String>['remedy run-1 5 grantRuleAndRetry shell(npm test)']);
    });

    for (final (String from, String Function(String action) said)
        in <(String, String Function(String))>[
          ('mobile', (String action) => l10n.workflowRunAppliedMobile(action)),
          ('web', (String action) => l10n.workflowRunAppliedWeb(action)),
        ]) {
      testWidgets('what was applied to the error is said, from where — $from', (
        WidgetTester tester,
      ) async {
        world.runs.runById['run-1'] = aRun(
          status: RunStatus.failed,
          steps: flowSteps,
          remediations: <RunRemediation>[
            RunRemediation(at: '2026-12-13T10:00:00Z', action: 'retry', errorSeq: 5, from: from),
          ],
        );
        await open(tester, 'fix');
        expect(inSheet(find.text(said(l10n.workflowRemediationRetry))), findsOneWidget);
      });
    }

    testWidgets('an imported run is history: nothing is offered', (WidgetTester tester) async {
      world.flows.flow = aRunFlow(imported: true);
      await open(tester, 'fix');
      expect(inSheet(find.text(l10n.workflowFlowImported)), findsOneWidget);
      expect(inSheet(find.text(l10n.workflowRemediationRetry)), findsNothing);
    });
  });

  testWidgets('S-144 · "edit and resume" is the web\'s: said, never a button', (
    WidgetTester tester,
  ) async {
    await open(tester, 'fix');
    final String edit = remediationText(l10n, 'editAndResume');
    expect(inSheet(find.text(l10n.workflowRemedyOnWeb(edit))), findsOneWidget);
    expect(inSheet(find.widgetWithText(FilledButton, edit)), findsNothing);
  });

  group('S-145 · applied first elsewhere', () {
    testWidgets('the 409 says what was applied, from where and when — and the run is read again', (
      WidgetTester tester,
    ) async {
      await open(tester, 'fix');
      final int reads = world.runs.runReads;
      world.runs.changeFailure = ServerFailure(
        code: remediationStaleCode,
        messageKey: 'workflow.error.remediationStale',
        traceId: 't',
        params: <String, String>{
          'by': 'user-1',
          'from': 'web',
          'at': DateTime.now().toUtc().subtract(const Duration(seconds: 30)).toIso8601String(),
          'action': 'retry',
        },
      );
      await tester.tap(inSheet(find.text(l10n.workflowRemediationRetry)));
      await tester.pumpAndSettle();
      expect(inSheet(find.text(l10n.workflowErrorRemediationStale)), findsOneWidget);
      expect(
        inSheet(
          find.textContaining(
            'Already applied: ${l10n.workflowRemediationRetry}, by you, ${l10n.workflowFlowStaleFromWeb}',
          ),
        ),
        findsOneWidget,
      );
      expect(world.runs.runReads, greaterThan(reads));
    });

    test('where it was applied from, in words — and nothing without a when', () {
      Failure stale(String from, {String at = '2026-12-13T10:00:00Z'}) => ServerFailure(
        code: remediationStaleCode,
        messageKey: 'workflow.error.remediationStale',
        traceId: 't',
        params: <String, String>{'from': from, 'at': at, 'action': 'stop'},
      );
      final DateTime now = DateTime.utc(2026, 12, 13, 10, 1, 5);
      expect(
        staleText(l10n, stale('mobile'), now),
        l10n.workflowFlowStaleApplied(
          l10n.workflowRemediationStop,
          l10n.workflowFlowStaleFromMobile,
          l10n.workflowDurationMinutes('1', '05'),
        ),
      );
      expect(staleText(l10n, stale('profile'), now), contains(l10n.workflowFlowStaleFromProfile));
      expect(staleText(l10n, stale('null'), now), contains(l10n.workflowFlowStaleFromElsewhere));
      expect(staleText(l10n, stale('web', at: 'null'), now), isNull);
      expect(staleText(l10n, const NetworkFailure(traceId: 't'), now), isNull);
      expect(staleText(l10n, null, now), isNull);
    });
  });
}
