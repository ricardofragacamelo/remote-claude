/// The batch selector of a run's flow (plan 36, B-28, S-141): the batches of its groups, each with
/// its state — choosing one draws the path that batch took.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/features/workflow_flow/domain/entities/run_flow.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The words of [item] in the selector: its label, or its iteration, and its state.
String batchText(AppLocalizations l10n, FlowItem item) => l10n.workflowFlowBatchItem(
  item.label ?? l10n.workflowFlowBatchIteration(item.index),
  itemStatusText(l10n, itemStatusNamed(item.status)),
);

/// [items] with one entry per index — the index is what the route asks a batch by.
List<FlowItem> _oncePerIndex(List<FlowItem> items) {
  final Set<int> seen = <int>{};
  return <FlowItem>[
    for (final FlowItem item in items)
      if (seen.add(item.index)) item,
  ];
}

/// The selector of [items], [selected] the one drawn.
class BatchSelector extends StatelessWidget {
  const BatchSelector({
    required this.items,
    required this.selected,
    required this.onSelected,
    super.key,
  });

  final List<FlowItem> items;
  final int? selected;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<FlowItem> shown = _oncePerIndex(items);
    return Padding(
      padding: const EdgeInsets.fromLTRB(Tokens.spaceMd, Tokens.spaceSm, Tokens.spaceMd, 0),
      child: DropdownButtonFormField<int>(
        // Rebuilt from the server's answer: the batch drawn is the one it says.
        key: ValueKey<int?>(selected),
        initialValue: shown.any((FlowItem item) => item.index == selected) ? selected : null,
        isExpanded: true,
        decoration: InputDecoration(
          labelText: l10n.workflowFlowBatch,
          border: const OutlineInputBorder(),
        ),
        items: <DropdownMenuItem<int>>[
          for (final FlowItem item in shown)
            DropdownMenuItem<int>(
              value: item.index,
              child: Text(batchText(l10n, item), overflow: TextOverflow.ellipsis),
            ),
        ],
        onChanged: (int? index) {
          if (index != null && index != selected) {
            onSelected(index);
          }
        },
      ),
    );
  }
}
