/// Where the flow opens, and how its screens stand (plan 36, B-28…B-30): "Flow" in the run screen,
/// "View the flow" in a workflow's sheet (S-146), a node in the route drawn in relief, the batch
/// selector (S-141), and the four states of the screen — offline keeping the drawing (S-135).
library;

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/network/ws_client.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/repositories/workflow_feed.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_node_box.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_node_sheet.dart';
import 'package:remote_claude/features/workflow_flow/workflow_flow.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/flow.dart';
import '../../../support/fakes/fake_workflow_repository.dart';
import '../../../support/flow_world.dart';
import '../../../support/pump_app.dart';

const FlowGraph _nothing = FlowGraph(nodes: <FlowNode>[], edges: <FlowEdge>[], width: 0, height: 0);

const WorkflowActivation _one = WorkflowActivation(version: 1, contentHash: 'hash-1');

void main() {
  late AppLocalizations l10n;
  late FlowWorld world;

  setUpAll(() async => l10n = await englishCatalogue());

  setUp(() {
    world = FlowWorld();
    world.runs
      ..runById['run-1'] = aRun(status: RunStatus.failed, steps: flowSteps)
      ..details['wf-1'] = const WorkflowDetail(
        id: 'wf-1',
        name: 'nightly',
        latestVersion: 1,
        latestValid: true,
        active: _one,
        lastActivation: _one,
      );
  });

  group('where it opens', () {
    test('the routes of the flow', () {
      expect(workflowRunFlowRouteFor('run 1'), '/workflows/runs/run%201/flow');
      expect(workflowRunFlowRouteFor('run-1', node: 'fix'), '/workflows/runs/run-1/flow?node=fix');
      expect(workflowFlowRouteFor('wf 1'), '/workflows/wf%201/flow');
    });

    testWidgets('"Flow" in the run screen opens the run\'s flow, and "back" returns to it', (
      WidgetTester tester,
    ) async {
      await world.pump(tester, '/workflows/runs/run-1');
      await tester.tap(find.byTooltip(l10n.workflowFlowOpen));
      await tester.pumpAndSettle();
      expect(find.byType(RunFlowPage), findsOneWidget);
      expect(find.text(l10n.workflowFlowTitle), findsOneWidget);
      expect(world.flows.reads, <String>['run-1']);

      await tester.pageBack();
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowRunTitle), findsOneWidget);
    });

    testWidgets(
      'S-146 · "View the flow" in a workflow\'s sheet draws it with no state, read only',
      (WidgetTester tester) async {
        final SemanticsHandle semantics = tester.ensureSemantics();
        await world.pump(tester, '/workflows');
        await tester.tap(find.text('nightly'));
        await tester.pumpAndSettle();
        await tester.tap(find.text(l10n.workflowFlowView));
        await tester.pumpAndSettle();

        expect(find.byType(WorkflowFlowPage), findsOneWidget);
        expect(world.flows.reads, <String>['workflow wf-1']);
        expect(find.text(l10n.workflowFlowReadOnly), findsOneWidget);
        expect(
          find.bySemanticsLabel(l10n.workflowFlowNodeLabel('fix', l10n.workflowFlowKindSession)),
          findsOneWidget,
        );
        // No state, and nothing to tap.
        expect(find.text(l10n.workflowFlowStateFailed), findsNothing);
        await tester.tap(flowNode('fix'));
        await tester.pumpAndSettle();
        expect(find.byType(FlowNodeSheet), findsNothing);
        semantics.dispose();
      },
    );

    testWidgets('a workflow whose version has no flow says so', (WidgetTester tester) async {
      world.flows.workflow = null;
      await world.pump(tester, '/workflows/wf-1/flow');
      expect(find.text(l10n.workflowFlowEmpty), findsOneWidget);
    });

    testWidgets('a workflow\'s flow refused is said, and tried again', (WidgetTester tester) async {
      world.flows.failure = const NetworkFailure(traceId: 't');
      await world.pump(tester, '/workflows/wf-2/flow');
      expect(find.text(l10n.commonActionRetry), findsOneWidget);
      world.flows
        ..failure = null
        ..workflow = aFlowGraph();
      await tester.tap(find.text(l10n.commonActionRetry));
      await tester.pumpAndSettle();
      expect(flowNode('fix'), findsOneWidget);
    });

    testWidgets('a node a push or a decision led to is drawn in relief', (
      WidgetTester tester,
    ) async {
      await world.pump(tester, workflowRunFlowRouteFor('run-1', node: 'fix'));
      final FlowNodeBox fix = tester.widget<FlowNodeBox>(
        find.descendant(of: flowNode('fix'), matching: find.byType(FlowNodeBox)),
      );
      expect(fix.highlighted, isTrue);
    });

    testWidgets('in Portuguese', (WidgetTester tester) async {
      await world.pump(tester, '/workflows/runs/run-1/flow', locale: const Locale('pt'));
      expect(find.text('Fluxo'), findsOneWidget);
      expect(find.textContaining('Esperando você'), findsOneWidget);
    });
  });

  group('the run\'s flow', () {
    testWidgets('S-141 · the batch selector draws the path another batch took', (
      WidgetTester tester,
    ) async {
      world.flows.byItem[0] = aRunFlow(item: 0, review: NodeState.skipped);
      await world.pump(tester, '/workflows/runs/run-1/flow');
      expect(
        find.text(
          l10n.workflowFlowBatchItem(
            l10n.workflowFlowBatchIteration(1),
            l10n.workflowItemStatusRunning,
          ),
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: flowNode('review'),
          matching: find.textContaining(l10n.workflowFlowStateDone),
        ),
        findsOneWidget,
      );

      await tester.tap(find.byType(DropdownButtonFormField<int>));
      await tester.pumpAndSettle();
      await tester.tap(
        find.text(l10n.workflowFlowBatchItem('part A', l10n.workflowItemStatusDone)).last,
      );
      await tester.pumpAndSettle();

      expect(world.flows.reads.last, 'run-1 item 0');
      expect(
        find.descendant(
          of: flowNode('review'),
          matching: find.textContaining(l10n.workflowFlowStateSkipped),
        ),
        findsOneWidget,
      );
    });

    testWidgets('a run without batches has no selector', (WidgetTester tester) async {
      world.flows.flow = RunFlow(runId: 'run-1', version: 1, graph: aFlowGraph());
      await world.pump(tester, '/workflows/runs/run-1/flow');
      expect(find.byType(DropdownButtonFormField<int>), findsNothing);
    });

    testWidgets('S-135 · offline, the last drawing stays and says so; back, it is read again', (
      WidgetTester tester,
    ) async {
      await world.pump(tester, '/workflows/runs/run-1/flow');
      world.move(ConnectionStatus.reconnecting);
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowFlowOffline), findsOneWidget);
      expect(flowNode('fix'), findsOneWidget);

      world.move(ConnectionStatus.ready);
      await tester.pump(flowWindow * 3);
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowFlowOffline), findsNothing);
      expect(world.flows.reads, hasLength(2));
    });

    testWidgets('S-134 · an event of the run redraws it; a refusal is said under the drawing', (
      WidgetTester tester,
    ) async {
      await world.pump(tester, '/workflows/runs/run-1/flow');
      world.feed.watching('w1');
      await tester.pump();
      world.flows.flow = aRunFlow(review: NodeState.running);
      world.feed.receive(
        const StepChanged(
          watchId: 'w1',
          seq: 1,
          runId: 'run-1',
          step: RunStep(seq: 6, step: 'review', status: StepStatus.running),
        ),
      );
      await tester.pump(flowWindow * 3);
      await tester.pumpAndSettle();
      expect(
        find.descendant(
          of: flowNode('review'),
          matching: find.textContaining(l10n.workflowFlowStateRunning),
        ),
        findsOneWidget,
      );

      world.flows.failure = const ServerFailure(
        code: 'WORKFLOW_RUN_NOT_FOUND',
        messageKey: 'workflow.error.runNotFound',
        traceId: 't',
      );
      world.feed.receive(
        const StepChanged(
          watchId: 'w1',
          seq: 2,
          runId: 'run-1',
          step: RunStep(seq: 6, step: 'review', status: StepStatus.succeeded),
        ),
      );
      await tester.pump(flowWindow * 3);
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowErrorRunNotFound), findsOneWidget);
      expect(flowNode('review'), findsOneWidget);
    });

    testWidgets('the first read refused is the screen\'s, with a retry; nothing to draw says so', (
      WidgetTester tester,
    ) async {
      world.flows.failure = const NetworkFailure(traceId: 't');
      await world.pump(tester, '/workflows/runs/run-1/flow');
      expect(flowNode('fix'), findsNothing);
      world.flows
        ..failure = null
        ..flow = aRunFlow(graph: _nothing);
      await tester.tap(find.text(l10n.commonActionRetry));
      await tester.pumpAndSettle();
      expect(find.text(l10n.workflowFlowEmpty), findsOneWidget);
    });

    testWidgets('meets the tap target, label and contrast guidelines', (WidgetTester tester) async {
      await world.pump(tester, '/workflows/runs/run-1/flow');
      await expectLater(tester, meetsGuideline(androidTapTargetGuideline));
      await expectLater(tester, meetsGuideline(labeledTapTargetGuideline));
      await expectLater(tester, meetsGuideline(textContrastGuideline));
    });
  });
}
