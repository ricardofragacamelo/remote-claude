/// The bar of the list (plan 18, B-39, S-140, S-141, S-146): where following stands — live, starting,
/// the socket down and coming back by itself, refused with its reason (the ceiling of follows, above
/// all) and "try again", or ended —, and what left the view for its ceiling.
library;

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/error/failure_messages.dart';
import 'package:remote_claude/core/widgets/message_strip.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_line.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/log_view.dart';
import 'package:remote_claude/features/diagnostics/presentation/providers/logs_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The bar of the view of [filter].
class LogListBar extends ConsumerWidget {
  const LogListBar({required this.filter, super.key});

  final LogFilter filter;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final LogsBoard board = ref.watch(logsControllerProvider(filter));
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? tail = _tailText(context, l10n, board);

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        if (tail != null)
          Semantics(
            liveRegion: true,
            child: TextStrip(
              icon: Icons.podcasts,
              text: tail,
              emphasis: board.tail == TailStatus.refused || board.tail == TailStatus.interrupted,
              action: board.tail == TailStatus.refused
                  ? TextButton(
                      onPressed: () =>
                          ref.read(logsControllerProvider(filter).notifier).retryFollow(),
                      child: Text(l10n.commonActionRetry),
                    )
                  : null,
            ),
          ),
        if (board.view.trimmed > 0)
          TextStrip(
            icon: Icons.vertical_align_top,
            text:
                '${l10n.diagnosticsLogsTrimmed('${board.view.trimmed}')} '
                '${l10n.diagnosticsLogsCapped('$viewCap')}',
          ),
      ],
    );
  }

  String? _tailText(BuildContext context, AppLocalizations l10n, LogsBoard board) {
    final Failure? refusal = board.tailFailure;

    return switch (board.tail) {
      TailStatus.off => null,
      TailStatus.starting => l10n.diagnosticsLogsTailStarting,
      TailStatus.live => l10n.diagnosticsLogsTailLive,
      TailStatus.interrupted => l10n.diagnosticsLogsTailInterrupted,
      TailStatus.ended => l10n.diagnosticsLogsTailEnded,
      TailStatus.refused => refusal == null ? null : failureText(context, refusal),
    };
  }
}
