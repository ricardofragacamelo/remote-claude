/// "Open on the web" of a run that failed (plan 41, B-14; D-20): the panel of the same run in the
/// browser, where its error, "Fix with the assistant" and "Edit and resume" are. The app fixes no
/// workflow, and the touch alone opens no session of the agent.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/config/app_config_provider.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/open_on_web.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The way to the run on the web — nothing for a run with no failure to fix.
class RunOnWeb extends ConsumerWidget {
  const RunOnWeb({required this.run, super.key});

  final WorkflowRun run;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    if (!run.hasFailureToFix) {
      return const SizedBox.shrink();
    }
    return Padding(
      padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceMd),
      child: Align(
        alignment: AlignmentDirectional.centerStart,
        child: OutlinedButton.icon(
          style: OutlinedButton.styleFrom(minimumSize: const Size(120, 48)),
          icon: const Icon(Icons.open_in_new),
          label: Text(AppLocalizations.of(context).workflowRunOpenOnWeb),
          onPressed: () => unawaited(
            openOnWeb(
              context,
              webAddressOf(
                ref.read(appConfigProvider),
                '/workflows/runs/${Uri.encodeComponent(run.summary.id)}',
              ),
            ),
          ),
        ),
      ),
    );
  }
}
