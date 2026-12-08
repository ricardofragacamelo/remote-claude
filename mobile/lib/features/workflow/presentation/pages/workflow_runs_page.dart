/// The runs of the workflows on the phone (plan 32, B-42, S-213): the ones in course first, then the
/// newest, each with its state, when it started, how long and what it spent — a new one appearing
/// as it starts, without reading again.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/workflow_screen.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The runs screen.
class WorkflowRunsPage extends ConsumerWidget {
  const WorkflowRunsPage({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final WorkflowRunsController runs = ref.read(workflowRunsControllerProvider.notifier);

    return WorkflowScreen<List<RunSummary>>(
      title: l10n.workflowRunsTitle,
      help: l10n.workflowRunsHelpBody,
      value: ref.watch(workflowRunsControllerProvider),
      labels: LoadedLabels(
        loading: l10n.workflowRunsLoading,
        emptyTitle: l10n.workflowRunsEmptyTitle,
        emptyDescription: l10n.workflowRunsEmptyBody,
      ),
      isEmpty: (List<RunSummary> list) => list.isEmpty,
      onRetry: () => unawaited(runs.refresh()),
      onLifecycle: runs.lifecycleChanged,
      builder: (List<RunSummary> list) =>
          ListView(children: <Widget>[for (final RunSummary run in list) RunTile(run: run)]),
    );
  }
}

/// One run of the list.
class RunTile extends StatelessWidget {
  const RunTile({required this.run, super.key});

  final RunSummary run;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final DateTime? startedAt = run.startedAt;

    return ListTile(
      leading: Icon(run.isActive ? Icons.play_circle_outline : Icons.check_circle_outline),
      title: Text(run.workflowName),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(runStatusText(l10n, run.status)),
          Text(
            startedAt == null
                ? l10n.workflowRunsNotStarted
                : l10n.workflowRunsStarted(dateAndTime(context, startedAt)),
          ),
          Wrap(
            spacing: 12,
            children: <Widget>[
              if (run.durationMs != null) Text(durationText(l10n, run.durationMs)),
              Text(costText(l10n, run.cost)),
              if (run.imported) Text(l10n.workflowRunImportedBadge),
            ],
          ),
        ],
      ),
      isThreeLine: true,
      trailing: const Icon(Icons.chevron_right),
      onTap: () => unawaited(context.push(workflowRunRouteFor(run.id))),
    );
  }
}
