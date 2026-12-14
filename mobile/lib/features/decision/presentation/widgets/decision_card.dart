/// One decision of the box, on a phone (plan 31, B-18): one question per step, as the
/// `question_card` of plan 24; options as big buttons; the recommended one marked, with why and how
/// sure, never chosen for the person; a text where one is asked, starting from its prefill; and a
/// phone that may not decide sees the card read only, with why.
library;

import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import 'package:remote_claude/core/error/failure_messages.dart';
import 'package:remote_claude/core/navigation/routes.dart';
import 'package:remote_claude/core/theme/app_theme.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/presentation/decision_answers.dart';
import 'package:remote_claude/features/decision/presentation/providers/decision_answer_controller.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The card of [decision].
class DecisionCard extends ConsumerWidget {
  const DecisionCard({
    required this.decision,
    required this.canDecide,
    required this.onOpenSession,
    super.key,
  });

  final DecisionItem decision;

  /// Whether this phone may answer — the fence of `permission.resolve` (D-06).
  final bool canDecide;

  /// Opens the session that backs it, when one does.
  final void Function(String sessionId)? onOpenSession;

  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final DecisionAnswering answering = ref.watch(decisionAnswerControllerProvider(decision.id));
    final DecisionAnswerController controller = ref.read(
      decisionAnswerControllerProvider(decision.id).notifier,
    );
    final DecisionEnd? end = answering.end ?? endOfDecision(decision);
    final bool closed = end != null && end is! DecisionFailed;
    final DecisionDraft draft = answering.draft;
    final int step = draft.step.clamp(0, decision.questions.length - 1);
    final DecisionQuestionItem? question = decision.questions.isEmpty
        ? null
        : decision.questions[step];
    final bool enabled = canDecide && !closed && !answering.sending;

    return Card(
      child: Padding(
        padding: const EdgeInsets.all(Tokens.spaceMd),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            Text(titleOf(l10n, decision), style: Theme.of(context).textTheme.titleMedium),
            if (decision.context case final String context?)
              Padding(
                padding: const EdgeInsets.only(top: Tokens.spaceSm),
                child: SelectableText(context),
              ),
            if (decision.evidenceSessionId case final String sessionId? when onOpenSession != null)
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton(
                  onPressed: () => onOpenSession!(sessionId),
                  child: Text(l10n.decisionsCardOpenSession),
                ),
              ),
            _RunEvidence(decision: decision),
            if (decision.questions.length > 1)
              Padding(
                padding: const EdgeInsets.only(top: Tokens.spaceSm),
                child: Text(l10n.decisionsCardProgress(step + 1, decision.questions.length)),
              ),
            if (question != null)
              _QuestionStep(
                question: question,
                draft: draft,
                enabled: enabled,
                onChange: controller.update,
              ),
            if (!canDecide && !closed)
              Padding(
                padding: const EdgeInsets.only(top: Tokens.spaceSm),
                child: Text(
                  l10n.decisionsCardReadOnly,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
            if (end != null) _Outcome(end: end),
            if (!closed && canDecide)
              _Steps(
                decision: decision,
                draft: draft,
                step: step,
                sending: answering.sending,
                onStep: (int next) => controller.update(draft.copyWith(step: next)),
                onAnswer: () => controller.answer(answersOf(decision, draft)),
              ),
          ],
        ),
      ),
    );
  }
}

/// One question: its options as big buttons, its text, its free answer.
class _QuestionStep extends StatelessWidget {
  const _QuestionStep({
    required this.question,
    required this.draft,
    required this.enabled,
    required this.onChange,
  });

  final DecisionQuestionItem question;
  final DecisionDraft draft;
  final bool enabled;
  final void Function(DecisionDraft draft) onChange;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final List<String> chosen = draft.selected[question.id] ?? const <String>[];
    final DecisionRecommendationItem? recommendation = question.recommendation;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        Padding(
          padding: const EdgeInsets.symmetric(vertical: Tokens.spaceSm),
          child: Text(promptOf(l10n, question), style: Theme.of(context).textTheme.bodyLarge),
        ),
        if (question.kind == DecisionQuestionKind.unknown) Text(l10n.decisionsCardUnknownKind),
        if (question.kind == DecisionQuestionKind.list) _ListEditor(step: this),
        for (final (String id, String label, String? description) in choicesOf(question, l10n))
          Padding(
            padding: const EdgeInsets.only(bottom: Tokens.spaceSm),
            child: _OptionButton(
              label: label,
              description: description,
              recommended: recommendation?.names(id) ?? false,
              chosen: chosen.contains(id),
              onPressed: enabled && _offered(question, draft, id)
                  ? () => onChange(choose(draft, question, id))
                  : null,
            ),
          ),
        if (recommendation != null)
          Text(
            // One the system makes on its own (a preflight) has no why: only how sure (D-91).
            recommendation.why.trim().isEmpty
                ? l10n.decisionsCardSure(confidenceOf(l10n, recommendation.confidence))
                : l10n.decisionsCardWhy(
                    recommendation.why,
                    confidenceOf(l10n, recommendation.confidence),
                  ),
            style: Theme.of(context).textTheme.bodySmall,
          ),
        if (needsText(question, draft))
          Padding(
            padding: const EdgeInsets.only(top: Tokens.spaceSm),
            child: TextFormField(
              key: ValueKey<String>('decision-text-${question.id}'),
              enabled: enabled,
              initialValue: textOf(question, draft),
              maxLength: decisionTextMax,
              minLines: 2,
              maxLines: 8,
              decoration: InputDecoration(labelText: l10n.decisionsCardText),
              onChanged: (String text) => onChange(typed(draft, question.id, text)),
            ),
          ),
        if (question.allowOther)
          TextFormField(
            enabled: enabled,
            initialValue: draft.other[question.id],
            maxLength: 2000,
            decoration: InputDecoration(labelText: l10n.decisionsCardOther),
            onChanged: (String other) => onChange(withOther(draft, question, other)),
          ),
      ],
    );
  }
}

/// One option: a big button, filled when chosen, marked when recommended.
class _OptionButton extends StatelessWidget {
  const _OptionButton({
    required this.label,
    required this.recommended,
    required this.chosen,
    required this.onPressed,
    this.description,
  });

  final String label;
  final String? description;
  final bool recommended;
  final bool chosen;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final Widget content = Padding(
      padding: const EdgeInsets.symmetric(vertical: Tokens.spaceSm),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Text(recommended ? '$label · ${l10n.decisionsCardRecommended}' : label),
          if (description != null) Text(description!, style: Theme.of(context).textTheme.bodySmall),
        ],
      ),
    );

    return Semantics(
      selected: chosen,
      child: chosen
          ? FilledButton(onPressed: onPressed, child: content)
          : OutlinedButton(onPressed: onPressed, child: content),
    );
  }
}

/// Back, next, and "Answer" on the last step — enabled once every question is answered.
class _Steps extends StatelessWidget {
  const _Steps({
    required this.decision,
    required this.draft,
    required this.step,
    required this.sending,
    required this.onStep,
    required this.onAnswer,
  });

  final DecisionItem decision;
  final DecisionDraft draft;
  final int step;
  final bool sending;
  final void Function(int step) onStep;
  final VoidCallback onAnswer;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final bool last = step >= decision.questions.length - 1;

    return Row(
      mainAxisAlignment: MainAxisAlignment.end,
      children: <Widget>[
        if (step > 0)
          TextButton(onPressed: () => onStep(step - 1), child: Text(l10n.decisionsCardBack)),
        if (!last)
          FilledButton(onPressed: () => onStep(step + 1), child: Text(l10n.decisionsCardNext))
        else
          FilledButton(
            onPressed: sending || !isComplete(decision, draft) ? null : onAnswer,
            child: Text(sending ? l10n.decisionsCardAnswering : l10n.decisionsCardAnswer),
          ),
      ],
    );
  }
}

/// How the decision ended, in a line.
class _Outcome extends StatelessWidget {
  const _Outcome({required this.end});

  final DecisionEnd end;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String text = switch (end) {
      DecisionAnswered(byDeadline: true) => l10n.decisionsOutcomeByDeadline,
      DecisionAnswered(from: 'web') => l10n.decisionsOutcomeByYouOnWeb,
      DecisionAnswered() => l10n.decisionsOutcomeByYou,
      DecisionGone(reason: 'cancelled') => l10n.decisionsOutcomeGoneCancelled,
      DecisionGone(reason: 'expired') => l10n.decisionsOutcomeGoneExpired,
      DecisionGone() => l10n.decisionsOutcomeGoneSuperseded,
      DecisionFailed(:final failure) => failureText(context, failure),
    };

    return Padding(
      padding: const EdgeInsets.symmetric(vertical: Tokens.spaceSm),
      child: Semantics(
        liveRegion: true,
        child: Text(
          text,
          style: end is DecisionFailed
              ? TextStyle(color: Theme.of(context).colorScheme.error)
              : null,
        ),
      ),
    );
  }
}

/// Whether an answer can be chosen now: approving a list asks for one that can run (S-208).
bool _offered(DecisionQuestionItem question, DecisionDraft draft, String id) =>
    question.kind != DecisionQuestionKind.list ||
    id != 'approve' ||
    isRunnable(question, itemsOf(question, draft));

/// The batches a planner proposed: to cut, reorder and rename — and why they cannot run as they
/// are, when they cannot (plan 34, S-208).
class _ListEditor extends StatelessWidget {
  const _ListEditor({required this.step});

  /// The question it edits the list of, with its draft.
  final _QuestionStep step;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final DecisionQuestionItem question = step.question;
    final DecisionDraft draft = step.draft;
    final List<String> items = itemsOf(question, draft);
    final int? max = question.itemsMax;
    final String? notice = switch (question.itemsNotice) {
      'empty' => l10n.decisionsListEmpty,
      'tooMany' => l10n.decisionsListTooMany('${max ?? 0}'),
      _ => null,
    };
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        if (notice != null)
          Text(notice, style: TextStyle(color: Theme.of(context).colorScheme.error)),
        EditableItems(
          items: items,
          enabled: step.enabled,
          onChanged: (List<String> next) => step.onChange(withItems(draft, question, next)),
        ),
        Padding(
          padding: const EdgeInsets.symmetric(vertical: Tokens.spaceSm),
          child: Text(
            max == null
                ? l10n.decisionsListCount(items.length)
                : l10n.decisionsListCountOf(items.length, max),
          ),
        ),
      ],
    );
  }
}

/// The log and the diff that back a decision of a run, opened on the phone (plan 34, S-209).
class _RunEvidence extends StatelessWidget {
  const _RunEvidence({required this.decision});

  final DecisionItem decision;

  @override
  Widget build(BuildContext context) {
    final AppLocalizations l10n = AppLocalizations.of(context);
    final String? runId = decision.runId;
    if (runId == null) {
      return const SizedBox.shrink();
    }
    return Wrap(
      spacing: Tokens.spaceSm,
      children: <Widget>[
        if (decision.runStep case final String step)
          TextButton(
            onPressed: () =>
                unawaited(context.push<void>(workflowRunFlowRouteFor(runId, node: step))),
            child: Text(l10n.decisionSeeInFlow),
          ),
        if (decision.evidenceLog case final String log)
          TextButton(
            onPressed: () => unawaited(
              openRunEvidence(
                context,
                runId: runId,
                log: log,
                title: l10n.workflowEvidenceLogTitle(log),
              ),
            ),
            child: Text(l10n.workflowEvidenceSeeLog),
          ),
        if (decision.evidenceDiffItem case final int item)
          TextButton(
            onPressed: () => unawaited(
              openRunEvidence(
                context,
                runId: runId,
                item: item,
                title: l10n.workflowEvidenceDiffTitle('#${item + 1}'),
              ),
            ),
            child: Text(l10n.workflowEvidenceSeeDiff),
          ),
      ],
    );
  }
}
