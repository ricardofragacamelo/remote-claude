/// One check of the health (plan 18, B-44, S-148): its state, what it measures and, in `warn` or
/// `fail`, the explanation and what to do — translated —, its details folded, "check only this one",
/// and, for an operator, "see in the logs" with the trace of the run.
library;

import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/features/diagnostics/domain/entities/health.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/status_card.dart';
import 'package:remote_claude/features/diagnostics/presentation/widgets/health_texts.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The card of [item].
class HealthItemTile extends StatelessWidget {
  const HealthItemTile({
    required this.item,
    required this.onCheckOne,
    super.key,
    this.checking = false,
    this.traceId,
  });

  final HealthItem item;

  /// Checks this item alone.
  final VoidCallback onCheckOne;

  /// It is being checked alone now.
  final bool checking;

  /// The trace of the run, for an operator — `null` for anybody else, or a run with none.
  final String? traceId;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final ThemeData theme = Theme.of(context);
    final String title = checkTitle(l10n, item);
    final String? fix = item.status.isProblem ? fixText(l10n, item) : null;
    final String? trace = traceId;

    return StatusCard(
      title: Text(title, style: theme.textTheme.titleSmall),
      status: item.status,
      children: <Widget>[
        const SizedBox(height: Tokens.spaceSm),
        Text(checkTextOf(l10n, item)),
        if (fix != null) ...<Widget>[
          const SizedBox(height: Tokens.spaceSm),
          Text(l10n.diagnosticsHealthWhatToDo, style: theme.textTheme.labelLarge),
          Text(fix),
        ],
        if (item.details != null) _Details(item: item),
        Wrap(
          spacing: Tokens.spaceSm,
          children: <Widget>[
            TextButton.icon(
              icon: const Icon(Icons.refresh),
              label: Text(l10n.diagnosticsHealthCheckOne(title)),
              onPressed: checking ? null : onCheckOne,
            ),
            if (trace != null)
              TextButton.icon(
                icon: const Icon(Icons.manage_search),
                label: Text(l10n.diagnosticsHealthSeeLogs),
                onPressed: () => unawaited(context.push(logsRouteForTrace(trace))),
              ),
          ],
        ),
      ],
    );
  }
}

/// What the check measured, folded until asked for.
class _Details extends StatelessWidget {
  const _Details({required this.item});

  final HealthItem item;

  @override
  Widget build(BuildContext context) => ExpansionTile(
    tilePadding: EdgeInsets.zero,
    title: Text(AppLocalizations.of(context).diagnosticsHealthDetails('${item.durationMs}')),
    children: <Widget>[
      Align(
        alignment: AlignmentDirectional.centerStart,
        child: SelectableText(
          const JsonEncoder.withIndent('  ').convert(item.details),
          style: identifierStyle(context),
        ),
      ),
    ],
  );
}
