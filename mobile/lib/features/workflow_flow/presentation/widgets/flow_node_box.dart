/// One node of the flow, where the backend placed it (plan 36, B-28; D-16): its shape and icon by its
/// kind, its state in colour, icon and words (D-15), tappable, and read by a screen reader as its
/// name, its kind and its state (S-139).
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_looks.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The widest a node's name is written before it ends in an ellipsis.
const double _nameWidth = 220;

/// The node [node], in the state [run] — none, for a flow without a run.
class FlowNodeBox extends StatelessWidget {
  const FlowNodeBox({
    required this.node,
    super.key,
    this.run,
    this.inside = 0,
    this.highlighted = false,
    this.onTap,
  });

  final FlowNode node;
  final NodeRun? run;

  /// How many steps a closed group holds — `0` for every other node.
  final int inside;

  /// Drawn in relief: the node a push or a decision led to.
  final bool highlighted;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    final ({IconData icon, NodeShape shape}) look = kindLook(node.kind);
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final OutlinedBorder border = borderOf(
      look.shape,
      Size(node.box.width, node.box.height),
      _side(scheme),
    );
    final bool frame = look.shape == NodeShape.frame;

    return Semantics(
      button: onTap != null,
      label: nodeLabel(AppLocalizations.of(context), node, run),
      excludeSemantics: true,
      onTap: onTap,
      child: Opacity(
        opacity: look.shape == NodeShape.ghost || node.unreachable ? 0.6 : 1,
        child: Material(
          shape: border,
          color: frame ? Colors.transparent : scheme.surfaceContainerHigh,
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: onTap,
            customBorder: border,
            child: Padding(
              padding: const EdgeInsets.all(6),
              child: FittedBox(
                fit: BoxFit.scaleDown,
                alignment: frame ? Alignment.topLeft : Alignment.center,
                child: _Content(node: node, run: run, icon: look.icon, inside: inside),
              ),
            ),
          ),
        ),
      ),
    );
  }

  BorderSide _side(ColorScheme scheme) {
    final NodeRun? state = run;
    if (highlighted) {
      return BorderSide(color: scheme.primary, width: 4);
    }
    if (state == null) {
      return BorderSide(color: scheme.outline);
    }
    return BorderSide(color: stateLook(state.state, scheme).color, width: state.current ? 3 : 2);
  }
}

/// What a node says: its icon and name, its state, and its notes.
class _Content extends StatelessWidget {
  const _Content({required this.node, required this.run, required this.icon, required this.inside});

  final FlowNode node;
  final NodeRun? run;
  final IconData icon;
  final int inside;

  @override
  Widget build(BuildContext context) {
    final NodeRun? state = run;
    final TextTheme text = Theme.of(context).textTheme;
    final AppLocalizations l10n = AppLocalizations.of(context);

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.start,
      children: <Widget>[
        Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 4,
          children: <Widget>[
            Icon(icon, size: 16),
            ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: _nameWidth),
              child: Text(
                nodeName(l10n, node),
                style: text.labelLarge,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
            ),
          ],
        ),
        if (state != null) _StateLine(run: state),
        for (final String note in _notes(l10n)) Text(note, style: text.labelSmall),
      ],
    );
  }

  List<String> _notes(AppLocalizations l10n) => <String>[
    if (node.errors > 0) l10n.workflowFlowNodeErrors(node.errors),
    if (inside > 0) l10n.workflowFlowNodeSteps(inside),
    if (node.unreachable) l10n.workflowFlowNodeUnreachable,
  ];
}

/// The state of a node in the run: its icon in its colour, its word, the visits and "is here".
class _StateLine extends StatelessWidget {
  const _StateLine({required this.run});

  final NodeRun run;

  @override
  Widget build(BuildContext context) {
    final ColorScheme scheme = Theme.of(context).colorScheme;
    final ({IconData icon, Color color}) look = stateLook(run.state, scheme);
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String words = <String>[
      stateText(l10n, run.state),
      if (run.visits > 1) l10n.workflowFlowNodeVisits(run.visits),
      if (run.current) l10n.workflowFlowNodeHere,
    ].join(' · ');

    return Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 4,
      children: <Widget>[
        Icon(look.icon, size: 14, color: look.color),
        Text(
          words,
          style: Theme.of(context).textTheme.labelMedium?.copyWith(color: scheme.onSurfaceVariant),
        ),
      ],
    );
  }
}
