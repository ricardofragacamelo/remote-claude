/// The flow of one run (plan 36, B-28, B-29): drawn where the web draws it, live, with the batch
/// selector of its groups, and a tap on a node opening what it ran and what it offers. Opened from the
/// run screen's "Flow"; with a node in the route, that node is drawn in relief.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/flow_graph.dart';
import 'package:remote_claude/features/workflow_flow/presentation/flow_words.dart';
import 'package:remote_claude/features/workflow_flow/presentation/providers/run_graph_controller.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/batch_selector.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_canvas.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_node_sheet.dart';
import 'package:remote_claude/features/workflow_flow/presentation/widgets/flow_note.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The flow screen of run [runId].
class RunFlowPage extends ConsumerWidget {
  const RunFlowPage({required this.runId, super.key, this.node});

  final String runId;

  /// The node to draw in relief — the one a push or a decision led to.
  final String? node;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final RunGraphController controller = ref.read(runGraphControllerProvider(runId).notifier);

    return WorkflowScreen<RunFlowView>(
      title: l10n.workflowFlowTitle,
      help: (String _) => l10n.workflowFlowHelpBody,
      value: ref.watch(runGraphControllerProvider(runId)),
      labels: flowLabels(l10n),
      isEmpty: (RunFlowView view) => view.flow.graph.nodes.isEmpty,
      onRetry: () => unawaited(controller.refresh()),
      onLifecycle: controller.lifecycleChanged,
      builder: (RunFlowView view) => Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: <Widget>[
          if (!view.online) FlowNote(l10n.workflowFlowOffline, live: true),
          if (view.failure case final Failure failure when failure is! NetworkFailure)
            RefusalLine(failure: failure),
          if (view.flow.items.isNotEmpty)
            BatchSelector(
              items: view.flow.items,
              selected: view.flow.item,
              onSelected: (int item) => unawaited(controller.showItem(item)),
            ),
          Expanded(
            child: FlowCanvas(
              graph: view.flow.graph,
              run: view.flow,
              highlight: node ?? view.flow.relief,
              onNode: (FlowNode tapped) =>
                  unawaited(openFlowNode(context, runId: runId, node: tapped)),
            ),
          ),
        ],
      ),
    );
  }
}
