/// The top of the health screen (plan 18, B-44, S-148, S-150, S-152): "all is well" or how many
/// problems, when it was checked, and "check again" — off, with the reason, above the backend's pace.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/health_controller.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/status_card.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The summary of [board].
class HealthSummary extends ConsumerWidget {
  const HealthSummary({required this.board, super.key});

  final HealthBoard board;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final HealthReport? report = board.report;
    final ThemeData theme = Theme.of(context);
    final bool canCheck = board.canCheckAgainAt(DateTime.now());

    return Semantics(
      container: true,
      label: l10n.diagnosticsHealthSummaryLabel,
      liveRegion: true,
      child: StatusCard(
        title: Text(_headline(l10n, report), style: theme.textTheme.titleMedium),
        status: report?.status,
        children: <Widget>[
          if (report != null)
            Text(
              report.cached
                  ? l10n.diagnosticsHealthCheckedAtCached(dateAndTime(context, report.checkedAt))
                  : l10n.diagnosticsHealthCheckedAt(dateAndTime(context, report.checkedAt)),
            ),
          if (board.unreachable)
            Padding(
              padding: const EdgeInsets.only(top: Tokens.spaceSm),
              child: Text(
                report == null
                    ? l10n.diagnosticsHealthUnreachable
                    : l10n.diagnosticsHealthUnreachableLast(dateAndTime(context, report.checkedAt)),
                style: theme.textTheme.bodyMedium?.copyWith(color: theme.colorScheme.error),
              ),
            ),
          const SizedBox(height: Tokens.spaceSm),
          FilledButton.icon(
            icon: const Icon(Icons.refresh),
            label: Text(
              board.checking ? l10n.diagnosticsHealthChecking : l10n.diagnosticsHealthCheckAgain,
            ),
            onPressed: canCheck
                ? () => ref.read(healthControllerProvider.notifier).checkAgain()
                : null,
          ),
          if (board.retryAfterSeconds != null)
            Text(l10n.diagnosticsHealthRateLimited('${board.retryAfterSeconds}')),
        ],
      ),
    );
  }

  String _headline(AppLocalizations l10n, HealthReport? report) {
    if (report == null) {
      return l10n.diagnosticsHealthNotYet;
    }
    final int problems = report.problems;
    return problems == 0
        ? l10n.diagnosticsHealthAllWell
        : l10n.diagnosticsHealthProblems('$problems');
  }
}
