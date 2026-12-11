/// One decision of the box's list (plan 31, B-17): what it is, and a tap that opens its card — a
/// request of a session on the session's own card (D-20), any other decision on its own.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/presentation/decision_answers.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// One decision of the list: what it is, and a tap that opens its card.
class DecisionRow extends StatelessWidget {
  const DecisionRow({required this.decision, super.key});

  final DecisionItem decision;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? sessionId = decision.sessionId;
    final String? requestId = decision.requestId;
    final String title = decision.isProjected
        ? switch (decision.source) {
            'question' => l10n.decisionsSourceQuestion,
            'plan' => l10n.decisionsSourcePlan,
            _ => l10n.decisionsSourcePermission,
          }
        : titleOf(l10n, decision);

    return ListTile(
      title: Text(title),
      subtitle: decision.questions.isEmpty ? null : Text(promptOf(l10n, decision.questions.first)),
      trailing: const Icon(Icons.chevron_right),
      onTap: () => unawaited(
        context.push(
          sessionId != null && requestId != null
              ? permissionRouteFor(sessionId, requestId)
              : decisionRouteFor(decision.id),
        ),
      ),
    );
  }
}
