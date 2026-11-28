/// What a screen shows when loading failed.
///
/// It translates `failure.messageKey`, offers a way out, and shows the `traceId`. The trace is
/// not decoration: in a published app the user's report is frequently the only lead there is — so
/// it can be copied, and an operator opens the backend's lines of it in one tap (plan 18, B-40,
/// S-142).
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/core/error/failure_messages.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/core/widgets/content_column.dart';
import 'package:remote_claude/core/widgets/copy_text.dart';
import 'package:remote_claude/core/widgets/screen_context.dart';
import 'package:remote_claude/core/widgets/trace_link.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The error state of a screen.
class ErrorView extends StatelessWidget {
  const ErrorView({required this.failure, this.onRetry, super.key});

  /// What went wrong.
  final Failure failure;

  /// The recovery action, when there is one to offer.
  final VoidCallback? onRetry;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final ThemeData theme = context.theme;

    return ContentColumn(
      children: <Widget>[
        Row(
          children: <Widget>[
            // Colour comes from the scheme, never from a literal: a destructive card that is
            // unreadable in the dark theme is a real problem, not a cosmetic one.
            Icon(Icons.error_outline, color: theme.colorScheme.error),
            const SizedBox(width: Tokens.spaceSm),
            Expanded(child: Text(failureText(context, failure), style: theme.textTheme.bodyLarge)),
          ],
        ),
        const SizedBox(height: Tokens.spaceSm),
        Text(l10n.commonErrorTraceLabel(failure.traceId), style: identifierStyle(context)),
        if (failure.traceId != unknownTraceId) _TraceActions(traceId: failure.traceId),
        if (onRetry != null) ...<Widget>[
          const SizedBox(height: Tokens.spaceMd),
          FilledButton(onPressed: onRetry, child: Text(l10n.commonActionRetry)),
        ],
      ],
    );
  }
}

/// What can be done with the trace of a failure: copy it — always —, and, for an operator, open the
/// backend's lines of it.
class _TraceActions extends StatelessWidget {
  const _TraceActions({required this.traceId});

  final String traceId;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = context.l10n;
    final TraceDestination? destination = TraceLinkScope.of(context);

    return Wrap(
      spacing: Tokens.spaceSm,
      children: <Widget>[
        TextButton.icon(
          onPressed: () => unawaited(copyAndSay(context, traceId, l10n.commonErrorTraceCopied)),
          icon: const Icon(Icons.copy),
          label: Text(l10n.commonErrorCopyTrace),
        ),
        if (destination != null)
          TextButton.icon(
            icon: const Icon(Icons.manage_search),
            label: Text(l10n.commonErrorSeeInLogs),
            onPressed: () => unawaited(context.push(destination(traceId))),
          ),
      ],
    );
  }
}
