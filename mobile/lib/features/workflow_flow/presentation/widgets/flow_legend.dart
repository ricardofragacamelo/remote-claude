/// The legend of the flow, opened by a button (plan 36, B-28, S-139): every kind of step with its
/// icon, every kind of link with its stroke and what it means, and the six states of a run in
/// colour, icon and words (D-15).
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/message_strip.dart';
import 'package:remote_claude/core/widgets/section_heading.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_looks.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_words.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_painter.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// Opens the legend — with the states of a run only when [withStates].
Future<void> openFlowLegend(BuildContext context, {required bool withStates}) =>
    showSheet<void>(context, (BuildContext _) => FlowLegend(withStates: withStates));

/// The legend.
class FlowLegend extends StatelessWidget {
  const FlowLegend({required this.withStates, super.key});

  /// Whether the flow drawn is a run's.
  final bool withStates;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    return ListView(
      shrinkWrap: true,
      padding: const EdgeInsets.only(bottom: Tokens.spaceMd),
      children: <Widget>[
        ListTile(
          title: Text(l10n.workflowFlowLegend, style: Theme.of(context).textTheme.titleLarge),
        ),
        SectionHeading(l10n.workflowFlowLegendKinds),
        for (final NodeKind kind in NodeKind.values)
          ListTile(
            dense: true,
            leading: Icon(kindLook(kind).icon),
            title: Text(kindText(l10n, kind)),
          ),
        SectionHeading(l10n.workflowFlowLegendEdges),
        for (final EdgeKind kind in EdgeKind.values)
          ListTile(
            dense: true,
            leading: _EdgeSample(kind: kind),
            title: Text(edgeText(l10n, kind)),
            subtitle: Text(edgeMeaning(l10n, kind)),
          ),
        if (withStates) ...<Widget>[
          SectionHeading(l10n.workflowFlowLegendStates),
          for (final NodeState state in NodeState.values) _StateEntry(state: state),
        ],
      ],
    );
  }
}

/// One state: its icon, in its colour, and its word.
class _StateEntry extends StatelessWidget {
  const _StateEntry({required this.state});

  final NodeState state;

  @override
  Widget build(BuildContext context) {
    final ({IconData icon, Color color}) look = stateLook(state, Theme.of(context).colorScheme);
    return ListTile(
      dense: true,
      leading: Icon(look.icon, color: look.color),
      title: Text(stateText(AppLocalizations.of(context), state)),
    );
  }
}

/// A short line stroked as an edge of [kind] is.
class _EdgeSample extends StatelessWidget {
  const _EdgeSample({required this.kind});

  final EdgeKind kind;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: 48,
    height: 16,
    child: CustomPaint(
      painter: FlowPainter(
        edges: <FlowEdge>[
          FlowEdge(
            id: kind.wire,
            from: '',
            to: '',
            kind: kind,
            points: const <FlowPoint>[FlowPoint(2, 8), FlowPoint(46, 8)],
          ),
        ],
        scheme: Theme.of(context).colorScheme,
        labelStyle: const TextStyle(),
      ),
    ),
  );
}
