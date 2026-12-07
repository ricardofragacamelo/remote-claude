/// "Opened by the workflow X" on a session a run opened (plan 32, B-43, S-218) — by the run the
/// session names, never by its title —, with the way to the run.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/features/workflow/presentation/providers/workflow_run_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The badge of a session opened by the run [runId]; a tap opens the run.
class WorkflowSessionBadge extends ConsumerWidget {
  const WorkflowSessionBadge({required this.runId, super.key});

  final String runId;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? name = ref.watch(workflowRunNameProvider(runId)).value;

    return Align(
      alignment: AlignmentDirectional.centerStart,
      child: TextButton.icon(
        icon: const Icon(Icons.account_tree_outlined, size: 18),
        label: Text(name == null ? l10n.workflowBadgeUnnamed : l10n.workflowBadgeOpened(name)),
        onPressed: () => unawaited(context.push(workflowRunRouteFor(runId))),
      ),
    );
  }
}
