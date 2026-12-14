/// The words of the flow (plan 36, B-28; D-17): a node is named by its **kind**, a closed set, never
/// by the action of its step — the app carries none of the web's catalogue of actions.
library;

import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// What a flow screen says while it loads and when it has nothing to draw.
LoadedLabels flowLabels(AppLocalizations l10n) => LoadedLabels(
  loading: l10n.workflowFlowLoading,
  emptyTitle: l10n.workflowFlowEmpty,
  emptyDescription: l10n.workflowFlowEmptyBody,
);

/// The word of a node's [kind].
String kindText(AppLocalizations l10n, NodeKind kind) => switch (kind) {
  NodeKind.trigger => l10n.workflowFlowKindTrigger,
  NodeKind.session => l10n.workflowFlowKindSession,
  NodeKind.human => l10n.workflowFlowKindHuman,
  NodeKind.notify => l10n.workflowFlowKindNotify,
  NodeKind.wait => l10n.workflowFlowKindWait,
  NodeKind.check => l10n.workflowFlowKindCheck,
  NodeKind.run => l10n.workflowFlowKindRun,
  NodeKind.answer => l10n.workflowFlowKindAnswer,
  NodeKind.group => l10n.workflowFlowKindGroup,
  NodeKind.end => l10n.workflowFlowKindEnd,
  NodeKind.fail => l10n.workflowFlowKindFail,
  NodeKind.missing => l10n.workflowFlowKindMissing,
  NodeKind.step => l10n.workflowFlowKindStep,
};

/// The word of a node's [state] in a run (D-15).
String stateText(AppLocalizations l10n, NodeState state) => switch (state) {
  NodeState.done => l10n.workflowFlowStateDone,
  NodeState.running => l10n.workflowFlowStateRunning,
  NodeState.waiting => l10n.workflowFlowStateWaiting,
  NodeState.failed => l10n.workflowFlowStateFailed,
  NodeState.skipped => l10n.workflowFlowStateSkipped,
  NodeState.notRun => l10n.workflowFlowStateNotRun,
};

/// The word of an edge's [kind].
String edgeText(AppLocalizations l10n, EdgeKind kind) => switch (kind) {
  EdgeKind.next => l10n.workflowFlowEdgeNext,
  EdgeKind.branch => l10n.workflowFlowEdgeBranch,
  EdgeKind.otherwise => l10n.workflowFlowEdgeElse,
  EdgeKind.loopBack => l10n.workflowFlowEdgeLoopBack,
  EdgeKind.error => l10n.workflowFlowEdgeError,
  EdgeKind.exhausted => l10n.workflowFlowEdgeExhausted,
};

/// What an edge of [kind] means, for the legend.
String edgeMeaning(AppLocalizations l10n, EdgeKind kind) => switch (kind) {
  EdgeKind.next => l10n.workflowFlowLegendNext,
  EdgeKind.branch => l10n.workflowFlowLegendBranch,
  EdgeKind.otherwise => l10n.workflowFlowLegendElse,
  EdgeKind.loopBack => l10n.workflowFlowLegendLoopBack,
  EdgeKind.error => l10n.workflowFlowLegendError,
  EdgeKind.exhausted => l10n.workflowFlowLegendExhausted,
};

/// What a node is called on the canvas: the step's name, or its kind for a reserved node.
String nodeName(AppLocalizations l10n, FlowNode node) =>
    node.name.isEmpty ? kindText(l10n, node.kind) : node.name;

/// What a screen reader says of [node]: its name and kind, and its state when it is in a run (S-139).
String nodeLabel(AppLocalizations l10n, FlowNode node, NodeRun? run) {
  final String name = nodeName(l10n, node);
  final String kind = kindText(l10n, node.kind);
  return run == null
      ? l10n.workflowFlowNodeLabel(name, kind)
      : l10n.workflowFlowNodeLabelState(name, kind, stateText(l10n, run.state));
}

/// The text an edge carries on the canvas: the condition of a branch, written with symbols (D-19),
/// the word of the kinds that are not the plain `next`, and the visits a loop allows.
String? edgeLabel(AppLocalizations l10n, FlowEdge edge) => switch (edge.kind) {
  EdgeKind.next => null,
  EdgeKind.branch => edge.condition ?? edgeText(l10n, edge.kind),
  EdgeKind.loopBack when edge.maxVisits != null =>
    '${edgeText(l10n, edge.kind)} ${l10n.workflowFlowNodeVisits(edge.maxVisits!)}',
  _ => edgeText(l10n, edge.kind),
};
