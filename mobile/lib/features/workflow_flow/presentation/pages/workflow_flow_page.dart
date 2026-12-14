/// The flow of a workflow without a run (plan 36, B-30, S-146): the active version — or the latest,
/// when none is active —, drawn with no state, read only. The app does not edit (proposal §11.4).
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_words.dart';
import 'package:remote_claude/features/workflow_flow/presentation/providers/run_graph_controller.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_canvas.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_note.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The flow screen of workflow [workflowId].
class WorkflowFlowPage extends ConsumerWidget {
  const WorkflowFlowPage({required this.workflowId, super.key});

  final String workflowId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AsyncValue<FlowGraph?> graph = ref.watch(workflowFlowGraphProvider(workflowId));
    final AppLocalizations l10n = AppLocalizations.of(context);

    return WorkflowScreen<FlowGraph?>(
      title: l10n.workflowFlowTitle,
      help: (String _) => l10n.workflowFlowWorkflowHelpBody,
      value: graph,
      labels: flowLabels(l10n),
      isEmpty: (FlowGraph? graph) => graph == null || graph.nodes.isEmpty,
      onRetry: () => ref.invalidate(workflowFlowGraphProvider(workflowId)),
      builder: (FlowGraph? drawn) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          FlowNote(l10n.workflowFlowReadOnly),
          Expanded(child: FlowCanvas(graph: drawn!)),
        ],
      ),
    );
  }
}
