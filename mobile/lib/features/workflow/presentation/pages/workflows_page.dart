/// The workflows on the phone (plan 32, B-41): each with its name and its state, the global switch
/// on top — as the web left it, too (S-212) —, and a tap opening what the phone may do to one
/// (S-210, S-211, D-34).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/widgets/loaded_view.dart';
import 'package:remote_claude/core/widgets/message_strip.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_item.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_schedule.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_list_controller.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_run_controller.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/ask_first.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/workflow_schedule_view.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/workflow_screen.dart';
import 'package:remote_claude/features/workflow/presentation/widgets/workflow_sheet.dart';
import 'package:remote_claude/features/workflow/presentation/workflow_words.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The workflows screen.
class WorkflowsPage extends ConsumerStatefulWidget {
  const WorkflowsPage({super.key});

  @override
  ConsumerState<WorkflowsPage> createState() => _WorkflowsPageState();
}

class _WorkflowsPageState extends ConsumerState<WorkflowsPage> {
  /// The last change the server refused, said under the switch.
  Failure? _failure;

  WorkflowListController get _list => ref.read(workflowListControllerProvider.notifier);

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);

    return WorkflowScreen<WorkflowList>(
      title: l10n.workflowsTitle,
      help: l10n.workflowsHelpBody,
      actions: <Widget>[
        IconButton(
          tooltip: l10n.workflowsRunsAction,
          icon: const Icon(Icons.history),
          onPressed: () => unawaited(context.push(workflowRunsRoute)),
        ),
      ],
      value: ref.watch(workflowListControllerProvider),
      labels: LoadedLabels(
        loading: l10n.workflowsLoading,
        emptyTitle: l10n.workflowsEmptyTitle,
        emptyDescription: l10n.workflowsEmptyBody,
      ),
      isEmpty: (WorkflowList list) => list.items.isEmpty && !list.paused,
      onRetry: () => unawaited(_list.refresh()),
      onLifecycle: _list.lifecycleChanged,
      builder: (WorkflowList list) => ListView(
        children: <Widget>[
          _Switch(list: list, onChange: _setPaused),
          RefusalLine(failure: _failure),
          for (final WorkflowItem workflow in list.items)
            _WorkflowTile(workflow: workflow, onTap: () => unawaited(_open(workflow))),
        ],
      ),
    );
  }

  Future<void> _setPaused({required bool paused, required int running}) async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    if (paused &&
        !await askFirst(
          context,
          title: l10n.workflowsPauseTitle,
          body: l10n.workflowsPauseBody(running),
          keep: l10n.workflowsCancel,
          confirm: l10n.workflowsPauseAll,
        )) {
      return;
    }
    _settle(await _list.setPaused(paused: paused));
  }

  Future<void> _open(WorkflowItem workflow) async {
    final WorkflowChoice? choice = await showSheet<WorkflowChoice>(
      context,
      (BuildContext _) => WorkflowSheet(workflow: workflow),
    );
    if (!mounted || choice == null) {
      return;
    }
    switch (choice) {
      case RunWorkflow():
        unawaited(context.push(workflowStartRouteFor(workflow.id)));
      case ViewFlow():
        unawaited(context.push(workflowFlowRouteFor(workflow.id)));
      case OpenLastRun(:final String runId):
        unawaited(context.push(workflowRunRouteFor(runId)));
      case TurnOff():
        await _turnOff(workflow);
      case TurnOnAgain(:final WorkflowActivation activation):
        await _turnOnAgain(workflow, activation);
    }
  }

  Future<void> _turnOff(WorkflowItem workflow) async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    if (await askFirst(
      context,
      title: l10n.workflowsDeactivateTitle(workflow.name),
      body: l10n.workflowsDeactivateBody,
      keep: l10n.workflowsCancel,
      confirm: l10n.workflowsDeactivate,
    )) {
      _settle(await _list.deactivate(workflow.id));
    }
  }

  Future<void> _turnOnAgain(WorkflowItem workflow, WorkflowActivation activation) async {
    final AppLocalizations l10n = AppLocalizations.of(context);
    if (await askFirst(
      context,
      title: l10n.workflowsReactivateTitle(workflow.name),
      body: l10n.workflowsReactivateBody(activation.version),
      keep: l10n.workflowsCancel,
      confirm: l10n.workflowsReactivateConfirm,
      destructive: false,
    )) {
      _settle(await _list.reactivate(workflow.id, activation));
    }
  }

  void _settle(Failure? failure) {
    if (mounted) {
      setState(() => _failure = failure);
    }
  }
}

/// The global switch, as it stands — and how many runs pausing would stop.
class _Switch extends ConsumerWidget {
  const _Switch({required this.list, required this.onChange});

  final WorkflowList list;
  final Future<void> Function({required bool paused, required int running}) onChange;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final int running = ref.watch(
      workflowRunsControllerProvider.select(
        (AsyncValue<List<RunSummary>> runs) =>
            runs.value?.where((RunSummary run) => run.isActive).length ?? 0,
      ),
    );

    return ListTile(
      leading: Icon(list.paused ? Icons.pause_circle_outline : Icons.play_circle_outline),
      title: Text(list.paused ? l10n.workflowsSwitchOff(list.held) : l10n.workflowsSwitchOn),
      trailing: list.paused
          ? FilledButton(
              onPressed: () => unawaited(onChange(paused: false, running: running)),
              child: Text(l10n.workflowsResumeAll),
            )
          : OutlinedButton(
              onPressed: () => unawaited(onChange(paused: true, running: running)),
              child: Text(l10n.workflowsPauseAll),
            ),
    );
  }
}

/// One workflow: its name, its state, its last run and — for a schedule — its next time and newest
/// miss (plan 37, S-100).
class _WorkflowTile extends StatelessWidget {
  const _WorkflowTile({required this.workflow, required this.onTap});

  final WorkflowItem workflow;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final WorkflowLastRun? last = workflow.lastRun;
    final WorkflowSchedule? schedule = workflow.schedule;

    return ListTile(
      leading: Icon(
        workflow.state == WorkflowState.invalid ? Icons.error_outline : Icons.account_tree_outlined,
      ),
      title: Text(workflow.name),
      subtitle: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(workflowStateText(l10n, workflow)),
          Text(
            last == null
                ? l10n.workflowsNeverRan
                : l10n.workflowsLastRun(runStatusText(l10n, runStatusNamed(last.status))),
          ),
          if (schedule != null) ScheduleLines(workflowId: workflow.id, schedule: schedule),
          // Read only on the phone: the trigger is narrowed on the web (plan 35, B-24).
          if (workflow.conflictsWith.isNotEmpty)
            Text(
              l10n.workflowConflictBadge(workflow.conflictsWith.join(', ')),
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
        ],
      ),
      isThreeLine: true,
      trailing: const Icon(Icons.chevron_right),
      onTap: onTap,
    );
  }
}
