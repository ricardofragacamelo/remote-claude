/// The backend's level, for an operator (plan 18, B-40, D-06, S-143): the current and the configured
/// one, "set the level", and — while it is not the configured one — the permanent notice with since
/// when, by whom, and "back to configured".
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/error/failure_messages.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/date_and_time.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/backend_level_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The level, and its controls.
class BackendLevelPanel extends ConsumerWidget {
  const BackendLevelPanel({super.key});

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final BackendLevel? level = ref.watch(backendLevelControllerProvider).value;
    final AppLocalizations l10n = AppLocalizations.of(context);

    if (level == null) {
      return const SizedBox.shrink();
    }

    final ThemeData theme = Theme.of(context);
    final DateTime? since = level.elevatedSince;

    return Card(
      color: level.isChanged ? theme.colorScheme.errorContainer : null,
      child: Padding(
        padding: const EdgeInsets.all(Tokens.spaceSm),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(l10n.diagnosticsLogsBackendLevel, style: theme.textTheme.labelLarge),
            Text(l10n.diagnosticsLogsLevelNow(level.current.name, level.configured.name)),
            if (level.isChanged) ...<Widget>[
              Text(l10n.diagnosticsStatusBackendLevel(level.current.name)),
              if (since != null)
                Text(
                  l10n.diagnosticsLogsLevelChanged(
                    dateAndTime(context, since),
                    level.changedBy ?? '—',
                  ),
                ),
              Text(l10n.diagnosticsLogsLevelNoDeadline),
            ],
            Wrap(
              spacing: Tokens.spaceSm,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: <Widget>[
                PopupMenuButton<LogLevel>(
                  tooltip: l10n.diagnosticsLogsSetLevel,
                  icon: const Icon(Icons.tune),
                  onSelected: (LogLevel chosen) => unawaited(
                    _after(
                      context,
                      ref.read(backendLevelControllerProvider.notifier).raise(chosen),
                    ),
                  ),
                  itemBuilder: (BuildContext _) => <PopupMenuEntry<LogLevel>>[
                    for (final LogLevel each in LogLevel.values)
                      PopupMenuItem<LogLevel>(value: each, child: Text(each.name)),
                  ],
                ),
                if (level.isChanged)
                  TextButton(
                    onPressed: () => unawaited(
                      _after(context, ref.read(backendLevelControllerProvider.notifier).revert()),
                    ),
                    child: Text(l10n.diagnosticsLogsRevertLevel(level.configured.name)),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }

  /// Says why the change did not happen, when it did not.
  Future<void> _after(BuildContext context, Future<Failure?> change) async {
    final ScaffoldMessengerState? messenger = ScaffoldMessenger.maybeOf(context);
    final Failure? failure = await change;
    if (failure != null && context.mounted) {
      messenger?.showSnackBar(SnackBar(content: Text(failureText(context, failure))));
    }
  }
}
