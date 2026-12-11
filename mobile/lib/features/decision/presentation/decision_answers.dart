/// The draft of a decision card, and the answers it sends (plan 31, B-18) — the same rules as the
/// web's, so a person who answers on either screen meets the same card.
library;

import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/presentation/providers/decision_answer_controller.dart';
import 'package:remote_claude/features/workflow/workflow.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

/// The most a text may be (D-23).
const int decisionTextMax = 20000;

/// The two answers of a `confirm`.
const List<String> confirmAnswers = <String>['yes', 'no'];

/// The two answers of a `list` (plan 34, D-31): run it as edited, or not at all.
const List<String> listAnswers = <String>['approve', 'reject'];

/// The most items a `list` runs with when it names no ceiling — the box's own.
const int _listMax = 50;

/// The list of a `list` question as it is now: as edited, else as proposed.
List<String> itemsOf(DecisionQuestionItem question, DecisionDraft draft) =>
    draft.items[question.id] ?? question.items;

/// The list of [question], edited.
DecisionDraft withItems(DecisionDraft draft, DecisionQuestionItem question, List<String> items) =>
    draft.copyWith(items: <String, List<String>>{...draft.items, question.id: items});

/// Whether a list can be approved as it is: one item at least, none blank, within the ceiling.
bool isRunnable(DecisionQuestionItem question, List<String> items) =>
    items.isNotEmpty &&
    items.length <= (question.itemsMax ?? _listMax) &&
    items.every((String item) => item.trim().isNotEmpty);

/// The choices a question offers: its options, or yes and no.
List<(String, String, String?)> choicesOf(DecisionQuestionItem question, AppLocalizations l10n) =>
    switch (question.kind) {
      DecisionQuestionKind.confirm => <(String, String, String?)>[
        ('yes', l10n.decisionsCardConfirmYes, null),
        ('no', l10n.decisionsCardConfirmNo, null),
      ],
      DecisionQuestionKind.list => <(String, String, String?)>[
        ('approve', l10n.decisionsListApprove, null),
        ('reject', l10n.decisionsListReject, null),
      ],
      _ => <(String, String, String?)>[
        for (final DecisionOptionItem option in question.options)
          (
            option.id,
            keyedText(l10n, option.labelKey, const <String, String>{}, option.label),
            option.description ?? _consequenceOf(l10n, option),
          ),
      ],
    };

/// What an option sets in motion, in the person's words (plan 34, S-209).
String? _consequenceOf(AppLocalizations l10n, DecisionOptionItem option) {
  final String? consequence = option.consequence;
  return consequence == null
      ? null
      : l10n.decisionsCardConsequence(
          keyedText(l10n, option.consequenceKey, const <String, String>{}, consequence),
        );
}

/// The title of a decision, in the person's words (plan 34, D-41).
String titleOf(AppLocalizations l10n, DecisionItem decision) => keyedText(
  l10n,
  decision.titleKey?.key,
  decision.titleKey?.params ?? const <String, String>{},
  decision.title,
);

/// The prompt of a question, in the person's words.
String promptOf(AppLocalizations l10n, DecisionQuestionItem question) => keyedText(
  l10n,
  question.promptKey?.key,
  question.promptKey?.params ?? const <String, String>{},
  question.prompt,
);

/// One choice: a single question replaces, a multi toggles; a single choice drops the free answer.
DecisionDraft choose(DecisionDraft draft, DecisionQuestionItem question, String optionId) {
  final List<String> current = draft.selected[question.id] ?? const <String>[];
  final bool multi = question.kind == DecisionQuestionKind.multi;
  final List<String> next = multi
      ? (current.contains(optionId)
            ? <String>[
                for (final String id in current)
                  if (id != optionId) id,
              ]
            : <String>[...current, optionId])
      : <String>[optionId];

  return draft.copyWith(
    selected: <String, List<String>>{...draft.selected, question.id: next},
    other: multi ? draft.other : (Map<String, String>.of(draft.other)..remove(question.id)),
  );
}

/// The text of a question, typed.
DecisionDraft typed(DecisionDraft draft, String questionId, String text) =>
    draft.copyWith(text: <String, String>{...draft.text, questionId: text});

/// The free answer; on a single question it replaces the choice.
DecisionDraft withOther(DecisionDraft draft, DecisionQuestionItem question, String other) =>
    draft.copyWith(
      other: <String, String>{...draft.other, question.id: other},
      selected: question.kind == DecisionQuestionKind.multi || other.isEmpty
          ? draft.selected
          : <String, List<String>>{...draft.selected, question.id: const <String>[]},
    );

/// Whether the question asks a text, now.
bool needsText(DecisionQuestionItem question, DecisionDraft draft) {
  if (question.kind == DecisionQuestionKind.text) {
    return true;
  }
  final List<String> chosen = draft.selected[question.id] ?? const <String>[];
  return question.options.any(
    (DecisionOptionItem option) => option.needsText && chosen.contains(option.id),
  );
}

/// The text as the card shows it: what was typed, else the prefill of the choice.
String textOf(DecisionQuestionItem question, DecisionDraft draft) {
  final String? typedText = draft.text[question.id];
  if (typedText != null) {
    return typedText;
  }
  final List<String> chosen = draft.selected[question.id] ?? const <String>[];
  for (final DecisionOptionItem option in question.options) {
    if (chosen.contains(option.id) && option.prefill != null) {
      return option.prefill!;
    }
  }
  return '';
}

/// Whether one question is answered enough to send.
bool isAnswered(DecisionQuestionItem question, DecisionDraft draft) =>
    question.kind == DecisionQuestionKind.list
    ? _listAnswered(question, draft)
    : question.kind != DecisionQuestionKind.unknown &&
          (question.kind == DecisionQuestionKind.text || _chose(question, draft)) &&
          _textFits(question, draft);

/// Whether an option was chosen, or a free answer typed.
/// A rejected list needs nothing more; an approved one, a list that can run (S-208).
bool _listAnswered(DecisionQuestionItem question, DecisionDraft draft) {
  final List<String> chosen = draft.selected[question.id] ?? const <String>[];
  return chosen.contains('reject') ||
      (chosen.contains('approve') && isRunnable(question, itemsOf(question, draft)));
}

bool _chose(DecisionQuestionItem question, DecisionDraft draft) =>
    (draft.selected[question.id]?.isNotEmpty ?? false) ||
    (draft.other[question.id]?.trim().isNotEmpty ?? false);

/// Whether the text, where one is asked, is there and within the bound.
bool _textFits(DecisionQuestionItem question, DecisionDraft draft) {
  if (!needsText(question, draft)) {
    return true;
  }
  final String text = textOf(question, draft).trim();
  return text.isNotEmpty && text.length <= decisionTextMax;
}

/// Whether every question is answered.
bool isComplete(DecisionItem decision, DecisionDraft draft) =>
    decision.questions.every((DecisionQuestionItem question) => isAnswered(question, draft));

/// The answers a draft sends, in the order of the questions.
List<DecisionAnswerItem> answersOf(
  DecisionItem decision,
  DecisionDraft draft,
) => <DecisionAnswerItem>[
  for (final DecisionQuestionItem question in decision.questions)
    DecisionAnswerItem(
      questionId: question.id,
      selected: question.kind == DecisionQuestionKind.text
          ? const <String>[]
          : draft.selected[question.id] ?? const <String>[],
      text: needsText(question, draft) ? textOf(question, draft) : null,
      other: (draft.other[question.id]?.trim().isEmpty ?? true) ? null : draft.other[question.id],
      items: _approvedItems(question, draft),
    ),
];

/// The list a `list` question was approved with, as edited — `null` for any other answer.
List<String>? _approvedItems(DecisionQuestionItem question, DecisionDraft draft) {
  final bool approved =
      question.kind == DecisionQuestionKind.list &&
      (draft.selected[question.id]?.contains('approve') ?? false);
  return approved
      ? <String>[for (final String item in itemsOf(question, draft)) item.trim()]
      : null;
}

/// The word for how sure a recommendation is.
String confidenceOf(AppLocalizations l10n, String confidence) => switch (confidence) {
  'high' => l10n.decisionsCardConfidenceHigh,
  'medium' => l10n.decisionsCardConfidenceMedium,
  _ => l10n.decisionsCardConfidenceLow,
};

/// The end a decision read from the server already has, when it is closed.
DecisionEnd? endOfDecision(DecisionItem decision) => switch (decision.status) {
  DecisionStatus.open => null,
  DecisionStatus.answered => DecisionAnswered(
    from: decision.answeredFrom,
    at: decision.answeredAt,
    byDeadline: decision.answeredByDeadline,
  ),
  DecisionStatus.cancelled => const DecisionGone('cancelled'),
  DecisionStatus.expired => const DecisionGone('expired'),
  DecisionStatus.superseded => const DecisionGone('superseded'),
};
