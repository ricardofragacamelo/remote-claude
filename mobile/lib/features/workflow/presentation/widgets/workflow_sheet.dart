/// What one workflow offers on the phone, in a sheet (plan 32, B-41, D-34): read from the server —
/// never from the row — so "turn on again" is offered only for the version that already ran, and a
/// version never active sends the person to the web.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/failure_line.dart';
import 'package:remote_claude/core/widgets/loading_view.dart';
import 'package:remote_claude/core/widgets/note_line.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_schedule.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_list_controller.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/workflow_schedule_view.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// What the person chose in the sheet — the screen under it does it.
sealed class WorkflowChoice {
  const WorkflowChoice();
}

/// Run it by hand.
final class RunWorkflow extends WorkflowChoice {
  const RunWorkflow();
}

/// Turn it off.
final class TurnOff extends WorkflowChoice {
  const TurnOff();
}

/// Turn [activation] on again.
final class TurnOnAgain extends WorkflowChoice {
  const TurnOnAgain(this.activation);

  final WorkflowActivation activation;
}

/// Draw its flow — the active version, or the latest (plan 36, B-30).
final class ViewFlow extends WorkflowChoice {
  const ViewFlow();
}

/// Open its last run.
final class OpenLastRun extends WorkflowChoice {
  const OpenLastRun(this.runId);

  final String runId;
}

/// The sheet of [workflow].
class WorkflowSheet extends ConsumerWidget {
  const WorkflowSheet({required this.workflow, super.key});

  final WorkflowItem workflow;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final AsyncValue<WorkflowDetail> detail = ref.watch(workflowDetailProvider(workflow.id));
    final Object? failure = detail.error;
    // The server's, once read; the row's until then (plan 37, B-17).
    final WorkflowSchedule? schedule = switch (detail.value) {
      final WorkflowDetail loaded? => loaded.schedule,
      null => workflow.schedule,
    };

    return SingleChildScrollView(
      padding: const EdgeInsets.all(Tokens.spaceMd),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        mainAxisSize: MainAxisSize.min,
        spacing: Tokens.spaceSm,
        children: <Widget>[
          Text(workflow.name, style: Theme.of(context).textTheme.titleLarge),
          NoteLine(workflowStateText(l10n, workflow)),
          if (schedule != null) ScheduleSection(schedule: schedule),
          if (failure != null)
            FailureLine(failure: asFailure(failure))
          else if (detail.value case final WorkflowDetail loaded?)
            ..._choices(context, l10n, loaded)
          else
            LoadingView(label: l10n.workflowsSheetLoading),
        ],
      ),
    );
  }

  List<Widget> _choices(BuildContext context, AppLocalizations l10n, WorkflowDetail detail) {
    void choose(WorkflowChoice choice) => Navigator.of(context).pop(choice);
    final WorkflowActivation? again = detail.reactivatable;
    final String? lastRun = workflow.lastRun?.id;

    return <Widget>[
      if (detail.active != null) ...<Widget>[
        FilledButton.icon(
          icon: const Icon(Icons.play_arrow),
          label: Text(l10n.workflowsRun),
          onPressed: () => choose(const RunWorkflow()),
        ),
        OutlinedButton.icon(
          icon: const Icon(Icons.power_settings_new),
          label: Text(l10n.workflowsDeactivate),
          onPressed: () => choose(const TurnOff()),
        ),
      ],
      if (again != null)
        FilledButton.icon(
          icon: const Icon(Icons.replay),
          label: Text(l10n.workflowsReactivate(again.version)),
          onPressed: () => choose(TurnOnAgain(again)),
        ),
      if (detail.reviewWaits) NoteLine(l10n.workflowsReviewOnWeb),
      TextButton.icon(
        icon: const Icon(Icons.account_tree_outlined),
        label: Text(l10n.workflowFlowView),
        onPressed: () => choose(const ViewFlow()),
      ),
      if (lastRun != null)
        TextButton.icon(
          icon: const Icon(Icons.history),
          label: Text(l10n.workflowsOpenLastRun),
          onPressed: () => choose(OpenLastRun(lastRun)),
        ),
    ];
  }
}
