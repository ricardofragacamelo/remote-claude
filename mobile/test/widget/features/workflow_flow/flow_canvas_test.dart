/// The flow drawn natively (plan 36, B-28): the nodes where the backend placed them, the edges along
/// their bends, a shape and an icon per kind (S-137); pinch and drag within limits, and "fit" (S-138);
/// a screen reader's words and the legend (S-139); the state in colour, icon and words, light and
/// dark (S-140).
library;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_looks.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_words.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_canvas.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_legend.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_node_box.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_painter.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/builders/flow.dart';
import '../../../support/pump_app.dart';

Finder _node(String id) => find.byKey(ValueKey<String>('flow-node-$id'));

void main() {
  late AppLocalizations l10n;

  setUpAll(() async => l10n = await englishCatalogue());

  Future<void> pump(
    WidgetTester tester, {
    FlowGraph? graph,
    RunFlow? run,
    String? highlight,
    ValueChanged<FlowNode>? onNode,
    ThemeData? theme,
  }) async {
    await tester.pumpApp(
      FlowCanvas(graph: graph ?? aFlowGraph(), run: run, highlight: highlight, onNode: onNode),
      theme: theme,
    );
    await tester.pumpAndSettle();
  }

  TransformationController transform(WidgetTester tester) =>
      tester.widget<InteractiveViewer>(find.byType(InteractiveViewer)).transformationController!;

  double scaleOf(WidgetTester tester) => transform(tester).value.entry(0, 0);

  FlowPainter painter(WidgetTester tester) => tester
      .widgetList<CustomPaint>(find.byType(CustomPaint))
      .map((CustomPaint paint) => paint.painter)
      .whereType<FlowPainter>()
      .single;

  OutlinedBorder shapeOf(WidgetTester tester, String id) =>
      tester
              .widget<Material>(
                find.descendant(of: _node(id), matching: find.byType(Material)).first,
              )
              .shape!
          as OutlinedBorder;

  group('S-137 · drawn where the backend placed it', () {
    testWidgets('each node at its absolute position and size, adding nothing', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      for (final FlowNode node in aFlowGraph().nodes) {
        final Positioned placed = tester.widget<Positioned>(_node(node.id));
        expect(
          (placed.left, placed.top, placed.width, placed.height),
          (node.box.x, node.box.y, node.box.width, node.box.height),
          reason: node.id,
        );
      }
      final SizedBox drawing = tester.widget<SizedBox>(
        find.descendant(of: find.byType(InteractiveViewer), matching: find.byType(SizedBox)).first,
      );
      expect((drawing.width, drawing.height), (700.0, 520.0));
    });

    testWidgets('the edges along their bends, each with its word — never one into the void', (
      WidgetTester tester,
    ) async {
      await pump(tester, run: aRunFlow());
      final FlowPainter drawn = painter(tester);
      expect(drawn.edges.map((FlowEdge edge) => edge.id), isNot(contains('e-loose')));
      expect(drawn.edges.firstWhere((FlowEdge e) => e.id == 'e-loop').points, hasLength(3));
      expect(drawn.labels, <String, String>{
        'e-branch': 'steps.review.output.verdict = approved',
        'e-else': l10n.workflowFlowEdgeElse,
        'e-loop': '${l10n.workflowFlowEdgeLoopBack} ${l10n.workflowFlowNodeVisits(3)}',
        'e-error': l10n.workflowFlowEdgeError,
        'e-exhausted': l10n.workflowFlowEdgeExhausted,
        'e-branch-bare': l10n.workflowFlowEdgeBranch,
      });
      expect(drawn.walked, <String, int>{'e-next': 1, 'e-branch': 1});
    });

    testWidgets('a shape and an icon per kind of node', (WidgetTester tester) async {
      await pump(tester);
      expect(shapeOf(tester, r'$trigger'), isA<StadiumBorder>());
      expect(shapeOf(tester, 'approve'), isA<BeveledRectangleBorder>());
      expect(shapeOf(tester, r'$end'), isA<CircleBorder>());
      expect(shapeOf(tester, 'review'), isA<RoundedRectangleBorder>());
      expect(
        (shapeOf(tester, 'batches') as RoundedRectangleBorder).borderRadius,
        BorderRadius.circular(16),
      );
      for (final (String id, NodeKind kind) in <(String, NodeKind)>[
        (r'$trigger', NodeKind.trigger),
        ('review', NodeKind.session),
        ('approve', NodeKind.human),
        ('check', NodeKind.check),
        (r'$fail', NodeKind.fail),
        (r'$missing:ghost', NodeKind.missing),
      ]) {
        expect(
          find.descendant(of: _node(id), matching: find.byIcon(kindLook(kind).icon)),
          findsOneWidget,
          reason: id,
        );
      }
      // A reserved node is named by its kind; a node's own notes are said in words.
      expect(
        find.descendant(of: _node(r'$end'), matching: find.text(l10n.workflowFlowKindEnd)),
        findsOneWidget,
      );
      expect(find.text(l10n.workflowFlowNodeErrors(2)), findsOneWidget);
      expect(find.text(l10n.workflowFlowNodeUnreachable), findsOneWidget);
    });

    testWidgets('a closed group is one node that says how many steps it holds', (
      WidgetTester tester,
    ) async {
      await pump(tester, graph: aFlowGraph(collapsed: true));
      expect(_node('fix'), findsNothing);
      expect(_node('check'), findsNothing);
      expect(find.text(l10n.workflowFlowNodeSteps(2)), findsOneWidget);
      expect(shapeOf(tester, 'batches'), isA<RoundedRectangleBorder>());
    });

    testWidgets('a group inside a group: the inner frame over the outer one', (
      WidgetTester tester,
    ) async {
      FlowNode group(String id, double size, {String? inside}) => FlowNode(
        id: id,
        name: id,
        kind: NodeKind.group,
        group: inside,
        box: FlowBox(x: 0, y: 0, width: size, height: size),
      );
      await pump(
        tester,
        graph: FlowGraph(
          width: 400,
          height: 400,
          nodes: <FlowNode>[
            group('inner', 200, inside: 'outer'),
            group('outer', 400),
          ],
          edges: const <FlowEdge>[],
          groups: const <FlowGroup>[
            FlowGroup(id: 'outer', children: <String>['inner']),
            FlowGroup(id: 'inner', children: <String>[]),
          ],
        ),
      );
      final List<ValueKey<String>> order = tester
          .widgetList<Positioned>(find.byType(Positioned))
          .map((Positioned placed) => placed.key)
          .whereType<ValueKey<String>>()
          .toList();
      expect(order, <ValueKey<String>>[
        const ValueKey<String>('flow-node-outer'),
        const ValueKey<String>('flow-node-inner'),
      ]);
    });

    testWidgets('a tap on a node hands it over; without a handler, nothing is a button', (
      WidgetTester tester,
    ) async {
      final List<String> tapped = <String>[];
      await pump(tester, onNode: (FlowNode node) => tapped.add(node.id));
      await tester.tap(_node('check'));
      await tester.tap(_node('review'));
      expect(tapped, <String>['check', 'review']);

      await pump(tester);
      await tester.tap(_node('check'));
      expect(tapped, hasLength(2));
    });
  });

  group('S-138 · zoom and pan', () {
    testWidgets('opens fitted, pinches only within its limits, and "fit" brings the whole back', (
      WidgetTester tester,
    ) async {
      await pump(tester);
      final InteractiveViewer viewer = tester.widget<InteractiveViewer>(
        find.byType(InteractiveViewer),
      );
      expect((viewer.minScale, viewer.maxScale), (flowMinScale, flowMaxScale));
      final Matrix4 fitted = transform(tester).value.clone();
      expect(fitted.entry(0, 0), closeTo(1, 0.001));

      Future<void> pinch(double from, double to) async {
        final Offset centre = tester.getCenter(find.byType(InteractiveViewer));
        final TestGesture one = await tester.startGesture(centre - Offset(from, 0), pointer: 1);
        final TestGesture two = await tester.startGesture(centre + Offset(from, 0), pointer: 2);
        await tester.pump();
        for (int step = 1; step <= 10; step += 1) {
          final double at = from + (to - from) * step / 10;
          await one.moveTo(centre - Offset(at, 0));
          await two.moveTo(centre + Offset(at, 0));
          await tester.pump();
        }
        await one.up();
        await two.up();
        await tester.pumpAndSettle();
      }

      await pinch(10, 380);
      expect(scaleOf(tester), closeTo(flowMaxScale, 0.001));
      await pinch(380, 2);
      final double least = scaleOf(tester);
      expect(least, lessThan(1));
      expect(least, greaterThanOrEqualTo(flowMinScale));
      // Out as far as it goes: a second pinch does not take it further.
      await pinch(380, 2);
      expect(scaleOf(tester), closeTo(least, 0.001));

      await tester.tap(find.byTooltip(l10n.workflowFlowFit));
      await tester.pump();
      expect(transform(tester).value, fitted);

      await tester.drag(find.byType(InteractiveViewer), const Offset(-120, -80));
      await tester.pumpAndSettle();
      expect(transform(tester).value, isNot(fitted));
      await tester.tap(find.byTooltip(l10n.workflowFlowFit));
      await tester.pump();
      expect(transform(tester).value, fitted);
    });

    testWidgets('a flow larger than the screen is zoomed out to fit it', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        graph: const FlowGraph(
          width: 4000,
          height: 3000,
          nodes: <FlowNode>[
            FlowNode(
              id: 'a',
              name: 'a',
              kind: NodeKind.step,
              box: FlowBox(x: 3800, y: 2900, width: 160, height: 56),
            ),
          ],
          edges: <FlowEdge>[],
        ),
      );
      expect(scaleOf(tester), lessThan(0.25));
    });
  });

  group('S-139 · read aloud, and the legend', () {
    testWidgets('each node says its name, its kind and its state', (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pump(tester, run: aRunFlow(), onNode: (FlowNode _) {});
      expect(
        find.bySemanticsLabel(
          l10n.workflowFlowNodeLabelState(
            'approve',
            l10n.workflowFlowKindHuman,
            l10n.workflowFlowStateWaiting,
          ),
        ),
        findsOneWidget,
      );
      expect(
        find.bySemanticsLabel(
          l10n.workflowFlowNodeLabelState(
            l10n.workflowFlowKindEnd,
            l10n.workflowFlowKindEnd,
            l10n.workflowFlowStateNotRun,
          ),
        ),
        findsOneWidget,
      );
      expect(
        tester.getSemantics(_node('approve')),
        matchesSemantics(
          label: l10n.workflowFlowNodeLabelState(
            'approve',
            l10n.workflowFlowKindHuman,
            l10n.workflowFlowStateWaiting,
          ),
          isButton: true,
          hasTapAction: true,
        ),
      );
      semantics.dispose();
    });

    testWidgets('without a run, a node says its name and its kind', (WidgetTester tester) async {
      final SemanticsHandle semantics = tester.ensureSemantics();
      await pump(tester);
      expect(
        find.bySemanticsLabel(l10n.workflowFlowNodeLabel('review', l10n.workflowFlowKindSession)),
        findsOneWidget,
      );
      semantics.dispose();
    });

    testWidgets('the legend opens from its button: kinds, links and — in a run — the states', (
      WidgetTester tester,
    ) async {
      // Tall enough for the whole legend at once.
      tester.view.physicalSize = const Size(800, 3200);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.reset);
      await pump(tester, run: aRunFlow());
      await tester.tap(find.byTooltip(l10n.workflowFlowLegend));
      await tester.pumpAndSettle();
      final Finder legend = find.byType(FlowLegend);
      Finder inLegend(String text) => find.descendant(of: legend, matching: find.text(text));
      for (final String word in <String>[
        l10n.workflowFlowLegendKinds,
        for (final NodeKind kind in NodeKind.values) kindText(l10n, kind),
        l10n.workflowFlowLegendEdges,
        for (final EdgeKind kind in EdgeKind.values) ...<String>[
          edgeText(l10n, kind),
          edgeMeaning(l10n, kind),
        ],
        l10n.workflowFlowLegendStates,
        for (final NodeState state in NodeState.values) stateText(l10n, state),
      ]) {
        expect(inLegend(word), findsOneWidget, reason: word);
      }
      expect(
        find.descendant(of: legend, matching: find.byType(CustomPaint)),
        findsNWidgets(EdgeKind.values.length),
      );

      await tester.tapAt(const Offset(10, 10));
      await tester.pumpAndSettle();
      expect(legend, findsNothing);
      await pump(tester);
      await tester.tap(find.byTooltip(l10n.workflowFlowLegend));
      await tester.pumpAndSettle();
      expect(inLegend(l10n.workflowFlowLegendEdges), findsOneWidget);
      expect(find.text(l10n.workflowFlowLegendStates), findsNothing);
    });
  });

  group('S-140 · the state in colour, icon and words', () {
    for (final (String name, ThemeData theme) in <(String, ThemeData)>[
      ('light', AppTheme.light()),
      ('dark', AppTheme.dark()),
    ]) {
      testWidgets('in the $name theme', (WidgetTester tester) async {
        await pump(tester, run: aRunFlow(), theme: theme);
        final ColorScheme scheme = theme.colorScheme;
        for (final (String id, NodeState state) in <(String, NodeState)>[
          (r'$trigger', NodeState.done),
          ('check', NodeState.running),
          ('approve', NodeState.waiting),
          ('fix', NodeState.failed),
          (r'$fail', NodeState.skipped),
          (r'$end', NodeState.notRun),
        ]) {
          final ({IconData icon, Color color}) look = stateLook(state, scheme);
          final Icon icon = tester.widget<Icon>(
            find.descendant(of: _node(id), matching: find.byIcon(look.icon)),
          );
          expect(icon.color, look.color, reason: '$id icon');
          expect(
            find.descendant(of: _node(id), matching: find.textContaining(stateText(l10n, state))),
            findsOneWidget,
            reason: '$id words',
          );
          expect(shapeOf(tester, id).side.color, look.color, reason: '$id outline');
        }
        // Where the run is, and how often it went through a node, in words too.
        expect(find.textContaining(l10n.workflowFlowNodeHere), findsOneWidget);
        expect(find.textContaining(l10n.workflowFlowNodeVisits(2)), findsOneWidget);
        expect(shapeOf(tester, 'approve').side.width, 3);
        expect(painter(tester).scheme, scheme);
        await expectLater(tester, meetsGuideline(textContrastGuideline));
      });
    }

    testWidgets('a node a push led to is drawn in relief', (WidgetTester tester) async {
      await pump(tester, run: aRunFlow(), highlight: 'fix');
      expect(tester.widget<FlowNodeBox>(find.byType(FlowNodeBox).at(4)).highlighted, isTrue);
      expect(shapeOf(tester, 'fix').side.width, 4);
    });
  });
}
