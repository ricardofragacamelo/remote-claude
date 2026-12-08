/// What the phone shows of the exchange of runs (plan 33, F4): the mark of an imported run, the
/// notice that a run is about to leave by its retention, and the strip of a file on its way to the
/// share sheet.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/core/widgets/message_strip.dart';
import 'package:remote_claude/features/workflow/domain/entities/workflow_run.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

const int _dayMs = 86400000;

/// The mark of an imported run (S-137): history from another installation — the file and when,
/// where the screen knows them, and that it was in course when exported.
class ImportedRunBadge extends StatelessWidget {
  const ImportedRunBadge({required this.summary, this.origin, super.key});

  final RunSummary summary;
  final ImportOrigin? origin;

  @override
  Widget build(BuildContext context) {
    if (!summary.imported) {
      return const SizedBox.shrink();
    }
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ImportOrigin? from = origin;
    final String? fileName = from?.fileName;
    final List<String> lines = <String>[
      l10n.workflowRunImportedBadge,
      if (from != null && fileName != null)
        l10n.workflowRunImportedFrom(fileName, dateAndTime(context, from.importedAt)),
      if (summary.isActive) l10n.workflowRunWasInCourse,
    ];
    return Semantics(
      label: lines.join('. '),
      excludeSemantics: true,
      child: Padding(
        padding: const EdgeInsets.symmetric(horizontal: Tokens.spaceMd, vertical: Tokens.spaceSm),
        child: Wrap(
          spacing: Tokens.spaceSm,
          crossAxisAlignment: WrapCrossAlignment.center,
          children: <Widget>[
            Chip(label: Text(l10n.workflowRunImportedBadge)),
            for (final String line in lines.skip(1)) Text(line),
          ],
        ),
      ),
    );
  }
}

/// The run leaves by the `runs.keep` of its workflow soon (S-139): in how many days, or with the next
/// run — with the shortcut to share its package before it goes.
class RetentionNote extends StatelessWidget {
  const RetentionNote({required this.retention, required this.onSharePackage, this.now, super.key});

  final RunRetention? retention;
  final VoidCallback? onSharePackage;

  /// Now — a test fixes it.
  final DateTime? now;

  @override
  Widget build(BuildContext context) {
    final RunRetention? leaving = retention;
    if (leaving == null) {
      return const SizedBox.shrink();
    }
    final AppLocalizations l10n = AppLocalizations.of(context);
    final DateTime? leavesAt = leaving.leavesAt;
    final String text = leavesAt == null
        ? l10n.workflowRunRetentionNextRun
        : l10n.workflowRunRetentionDays(
            ((leavesAt.difference(now ?? DateTime.now()).inMilliseconds) / _dayMs).ceil().clamp(
              0,
              365,
            ),
          );
    return Semantics(
      liveRegion: true,
      child: TextStrip(
        icon: Icons.schedule,
        text: text,
        action: TextButton(onPressed: onSharePackage, child: Text(l10n.workflowRunRetentionShare)),
      ),
    );
  }
}

/// A file of the run on its way (S-133, S-141): how much arrived, and the way to stop it.
class RunShareStrip extends StatelessWidget {
  const RunShareStrip({required this.fraction, required this.onStop, super.key});

  /// From 0 to 1 — `null` while the size is unknown.
  final double? fraction;
  final VoidCallback onStop;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    // As tall as its two lines, over the run it belongs to.
    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        LinearProgressIndicator(value: fraction, semanticsLabel: l10n.workflowRunSharing),
        TextStrip(
          text: l10n.workflowRunSharing,
          icon: Icons.ios_share,
          action: IconButton(
            onPressed: onStop,
            icon: const Icon(Icons.stop_circle_outlined),
            tooltip: l10n.workflowRunShareStop,
          ),
        ),
      ],
    );
  }
}
