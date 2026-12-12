/// What a card of a question or a plan says of a workflow answering it (plan 35, B-23): that one is
/// answering — the person may still answer first —, or why it came back and what it recommends.
library;

import 'package:flutter/material.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/features/permission/domain/entities/permission_request.dart';
import 'package:remote_claude/features/permission/domain/entities/workflow_answer.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The words of [reason], with the workflows that conflicted, when they did.
String handOverText(AppLocalizations l10n, HandOver handOver) => switch (handOver.reason) {
  HandOverReason.unsure => l10n.permissionHandedOverUnsure,
  HandOverReason.lowConfidence => l10n.permissionHandedOverLowConfidence,
  HandOverReason.invalidAnswer => l10n.permissionHandedOverInvalidAnswer,
  HandOverReason.invalidOutput => l10n.permissionHandedOverInvalidOutput,
  HandOverReason.timeout => l10n.permissionHandedOverTimeout,
  HandOverReason.failed => l10n.permissionHandedOverFailed,
  HandOverReason.conflict => l10n.permissionHandedOverConflict(
    handOver.conflict.map((WorkflowRef each) => each.workflowName).join(', '),
  ),
};

/// How sure the responder was, in words.
String confidenceText(AppLocalizations l10n, Confidence confidence) => switch (confidence) {
  Confidence.low => l10n.permissionConfidenceLow,
  Confidence.medium => l10n.permissionConfidenceMedium,
  Confidence.high => l10n.permissionConfidenceHigh,
};

/// "Being answered by the workflow «name»" — no push went out, and the card stays answerable.
class HandledByWorkflowBanner extends StatelessWidget {
  const HandledByWorkflowBanner({required this.workflow, super.key});

  final WorkflowRef workflow;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      liveRegion: true,
      child: Container(
        padding: const EdgeInsets.all(Tokens.spaceSm),
        color: theme.colorScheme.surfaceContainerHighest,
        child: Text(
          AppLocalizations.of(context).permissionWorkflowHandling(workflow.workflowName),
          style: theme.textTheme.bodySmall,
        ),
      ),
    );
  }
}

/// Why the request came back and what the workflow would have answered (D-24): the choice, why — the
/// agent's text, as text — and how sure. The choice is pre-selected on the card.
class WorkflowRecommendationView extends StatelessWidget {
  const WorkflowRecommendationView({required this.handOver, super.key});

  final HandOver handOver;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final WorkflowRecommendation? recommendation = handOver.recommendation;
    final String? choice = switch (recommendation?.approve) {
      true => l10n.permissionWorkflowApprove,
      false => l10n.permissionWorkflowReject,
      null => recommendation?.labels.join(', '),
    };
    final ThemeData theme = Theme.of(context);

    return Semantics(
      container: true,
      label: l10n.permissionWorkflowRecommended,
      child: Container(
        padding: const EdgeInsets.all(Tokens.spaceSm),
        decoration: BoxDecoration(border: Border.all(color: theme.colorScheme.outline)),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Text(handOverText(l10n, handOver), style: theme.textTheme.bodySmall),
            if (recommendation != null && choice != null && choice.isNotEmpty) ...<Widget>[
              const SizedBox(height: Tokens.spaceSm),
              Text(
                '${l10n.permissionWorkflowRecommended}: $choice '
                '(${confidenceText(l10n, recommendation.confidence)})',
                style: theme.textTheme.labelLarge,
              ),
              if (recommendation.why != null) Text(recommendation.why!),
            ],
          ],
        ),
      ),
    );
  }
}

/// The notice a card of [request] carries, when a workflow had anything to do with it — or nothing.
class WorkflowNotices extends StatelessWidget {
  const WorkflowNotices({required this.request, super.key});

  final PermissionRequest request;

  @override
  Widget build(BuildContext context) {
    final WorkflowRef? handledBy = request.handledBy;
    final HandOver? handedOver = request.handedOver;
    if (handledBy != null) {
      return HandledByWorkflowBanner(workflow: handledBy);
    }
    return handedOver == null
        ? const SizedBox.shrink()
        : WorkflowRecommendationView(handOver: handedOver);
  }
}
