/// The pieces of the drawing (plan 36, B-28): the words of the closed sets (D-17), the looks of the
/// states and the edges (D-15), the dashes and the arrow of an edge, and the fit of the whole (S-138).
library;

import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_looks.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_words.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_canvas.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_painter.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

import '../../../support/pump_app.dart';

void main() {
  late AppLocalizations en;
  late AppLocalizations pt;

  setUpAll(() async {
    en = await englishCatalogue();
    pt = await AppLocalizations.delegate.load(const Locale('pt'));
  });

  test('every kind, state and edge has its own word, in both languages — never a raw name', () {
    for (final AppLocalizations l10n in <AppLocalizations>[en, pt]) {
      final List<String> kinds = <String>[
        for (final NodeKind k in NodeKind.values) kindText(l10n, k),
      ];
      final List<String> states = <String>[
        for (final NodeState s in NodeState.values) stateText(l10n, s),
      ];
      final List<String> edges = <String>[
        for (final EdgeKind e in EdgeKind.values) edgeText(l10n, e),
      ];
      final List<String> meanings = <String>[
        for (final EdgeKind e in EdgeKind.values) edgeMeaning(l10n, e),
      ];
      for (final List<String> words in <List<String>>[kinds, states, edges, meanings]) {
        expect(words.toSet(), hasLength(words.length));
      }
      expect(kinds, isNot(contains('trigger')));
    }
    expect(stateText(pt, NodeState.notRun), 'Não executado');
  });

  test(
    'the edge\'s text: the condition with its symbols, the kind\'s word, the visits of a loop',
    () {
      FlowEdge edge(EdgeKind kind, {String? condition, int? maxVisits}) => FlowEdge(
        id: 'e',
        from: 'a',
        to: 'b',
        kind: kind,
        condition: condition,
        maxVisits: maxVisits,
      );
      expect(edgeLabel(en, edge(EdgeKind.next)), isNull);
      expect(edgeLabel(en, edge(EdgeKind.branch, condition: 'x ≥ 3')), 'x ≥ 3');
      expect(edgeLabel(en, edge(EdgeKind.branch)), en.workflowFlowEdgeBranch);
      expect(edgeLabel(en, edge(EdgeKind.loopBack)), en.workflowFlowEdgeLoopBack);
      expect(edgeLabel(pt, edge(EdgeKind.loopBack, maxVisits: 4)), 'volta ×4');
    },
  );

  test('every state its own icon and, in both themes, its colour', () {
    for (final ThemeData theme in <ThemeData>[AppTheme.light(), AppTheme.dark()]) {
      final List<({IconData icon, Color color})> looks = <({IconData icon, Color color})>[
        for (final NodeState s in NodeState.values) stateLook(s, theme.colorScheme),
      ];
      expect(looks.map((({IconData icon, Color color}) l) => l.icon).toSet(), hasLength(6));
      expect(looks.map((({IconData icon, Color color}) l) => l.color).toSet(), hasLength(6));
    }
  });

  test('else dashed, the loop dotted in its own colour, the alerts in the error colour', () {
    final ColorScheme scheme = AppTheme.light().colorScheme;
    expect(edgeStroke(EdgeKind.next, scheme).dashes, isNull);
    expect(edgeStroke(EdgeKind.otherwise, scheme).dashes, isNotNull);
    expect(edgeStroke(EdgeKind.loopBack, scheme).color, scheme.tertiary);
    expect(
      edgeStroke(EdgeKind.loopBack, scheme).dashes,
      isNot(edgeStroke(EdgeKind.otherwise, scheme).dashes),
    );
    expect(edgeStroke(EdgeKind.error, scheme).color, scheme.error);
    expect(edgeStroke(EdgeKind.exhausted, scheme).color, scheme.error);
    expect(edgeStroke(EdgeKind.branch, scheme).color, scheme.primary);
    expect(
      edgeStroke(EdgeKind.next, scheme, walked: true).width,
      greaterThan(edgeStroke(EdgeKind.next, scheme).width),
    );
    expect(kindLook(NodeKind.group).shape, NodeShape.frame);
    expect(
      borderOf(NodeShape.ghost, const Size(10, 10), BorderSide.none),
      isA<RoundedRectangleBorder>(),
    );
  });

  test('a path cut into dashes keeps every other piece', () {
    final Path line = polylineOf(const <FlowPoint>[FlowPoint(0, 0), FlowPoint(100, 0)]);
    final List<PathMetric> dashes = dashedOf(line, <double>[10, 10]).computeMetrics().toList();
    expect(dashes, hasLength(5));
    expect(dashes.first.length, closeTo(10, 0.01));
    expect(
      labelSpotOf(const <FlowPoint>[FlowPoint(0, 0), FlowPoint(10, 0), FlowPoint(10, 40)]),
      const Offset(10, 20),
    );
    expect(labelSpotOf(const <FlowPoint>[FlowPoint(0, 0), FlowPoint(10, 20)]), const Offset(5, 10));
  });

  test('the painter repaints only when what it draws changed', () {
    final ColorScheme scheme = AppTheme.light().colorScheme;
    const List<FlowEdge> edges = <FlowEdge>[
      FlowEdge(
        id: 'e',
        from: 'a',
        to: 'b',
        kind: EdgeKind.next,
        points: <FlowPoint>[FlowPoint(0, 0), FlowPoint(1, 1)],
      ),
    ];
    FlowPainter painter({Map<String, int> walked = const <String, int>{}, ColorScheme? colors}) =>
        FlowPainter(
          edges: edges,
          scheme: colors ?? scheme,
          labelStyle: const TextStyle(),
          walked: walked,
        );
    expect(painter().shouldRepaint(painter()), isFalse);
    expect(painter().shouldRepaint(painter(walked: <String, int>{'e': 1})), isTrue);
    expect(painter().shouldRepaint(painter(colors: AppTheme.dark().colorScheme)), isTrue);
  });

  test('fit: never zoomed in past the drawing\'s size, never out past the least scale', () {
    expect(fitOf(const Size(800, 600), 200, 100).entry(0, 0), 1);
    expect(fitOf(const Size(800, 600), 200, 100).getTranslation().x, 300);
    expect(fitOf(const Size(400, 400), 100000, 100000).entry(0, 0), flowMinScale);
    expect(fitOf(const Size(400, 400), 0, 0).entry(0, 0), 1);
    expect(boundaryOf(const Size(400, 400), 100, 100).left, 240);
  });
}
