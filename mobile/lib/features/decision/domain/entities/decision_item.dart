/// One decision of the box, as the app draws it (plan 31, B-16).
///
/// Named apart from the contract's `Decision`: the wire stops at the mapper, and the screens read
/// this. A pending permission request of a session is projected into the same shape (D-02), with
/// [sessionId] and [requestId] set and no [questions] — its card is the session's.
library;

import 'package:equatable/equatable.dart';

/// Where a decision is.
enum DecisionStatus { open, answered, superseded, cancelled, expired }

/// The four kinds of question (D-04), and one this build does not know — shown, never answered here.
enum DecisionQuestionKind { single, multi, confirm, text, list, unknown }

/// A text the backend wrote as a key of the catalogue, with its parameters (plan 34, D-41).
class DecisionKey extends Equatable {
  const DecisionKey(this.key, [this.params = const <String, String>{}]);

  final String key;
  final Map<String, String> params;

  @override
  List<Object?> get props => <Object?>[key, params];
}

/// One option of a choice.
class DecisionOptionItem extends Equatable {
  const DecisionOptionItem({
    required this.id,
    required this.label,
    this.description,
    this.consequence,
    this.needsText = false,
    this.prefill,
    this.labelKey,
    this.consequenceKey,
  });

  final String id;
  final String label;
  final String? description;

  /// What choosing it sets in motion.
  final String? consequence;

  /// Choosing it asks for a text too.
  final bool needsText;

  /// What that text starts as, editable.
  final String? prefill;

  /// The label and the consequence as keys, when the backend wrote them (plan 34).
  final String? labelKey;
  final String? consequenceKey;

  @override
  List<Object?> get props => <Object?>[
    id,
    label,
    description,
    consequence,
    needsText,
    prefill,
    labelKey,
    consequenceKey,
  ];
}

/// What whoever opened the decision recommends for one question (D-22).
class DecisionRecommendationItem extends Equatable {
  const DecisionRecommendationItem({
    required this.why,
    required this.confidence,
    this.option,
    this.options = const <String>[],
    this.text,
  });

  final String? option;
  final List<String> options;
  final String? text;
  final String why;

  /// `low`, `medium` or `high`.
  final String confidence;

  /// Whether [optionId] is what is recommended.
  bool names(String optionId) => option == optionId || options.contains(optionId);

  @override
  List<Object?> get props => <Object?>[option, options, text, why, confidence];
}

/// One question of a decision.
class DecisionQuestionItem extends Equatable {
  const DecisionQuestionItem({
    required this.id,
    required this.prompt,
    required this.kind,
    this.options = const <DecisionOptionItem>[],
    this.allowOther = false,
    this.recommendation,
    this.promptKey,
    this.items = const <String>[],
    this.itemsNotice,
    this.itemsMax,
  });

  final String id;
  final String prompt;
  final DecisionQuestionKind kind;
  final List<DecisionOptionItem> options;
  final bool allowOther;
  final DecisionRecommendationItem? recommendation;

  /// The prompt as a key, when the backend wrote it (plan 34).
  final DecisionKey? promptKey;

  /// The list a `list` proposes, why it cannot run as it is, and how many it may run with.
  final List<String> items;
  final String? itemsNotice;
  final int? itemsMax;

  @override
  List<Object?> get props => <Object?>[
    id,
    prompt,
    kind,
    options,
    allowOther,
    recommendation,
    promptKey,
    items,
    itemsNotice,
    itemsMax,
  ];
}

/// The answer to one question, as it goes to the server.
class DecisionAnswerItem extends Equatable {
  const DecisionAnswerItem({
    required this.questionId,
    this.selected = const <String>[],
    this.text,
    this.other,
    this.items,
  });

  final String questionId;
  final List<String> selected;
  final String? text;
  final String? other;

  /// The list approved, as edited, on a `list` answered `approve` (plan 34).
  final List<String>? items;

  @override
  List<Object?> get props => <Object?>[questionId, selected, text, other, items];
}

/// One decision of the box.
class DecisionItem extends Equatable {
  const DecisionItem({
    required this.id,
    required this.source,
    required this.title,
    required this.status,
    required this.createdAt,
    this.context,
    this.questions = const <DecisionQuestionItem>[],
    this.evidenceSessionId,
    this.blocks,
    this.deadline,
    this.answeredByDeadline = false,
    this.answeredFrom,
    this.answeredAt,
    this.closedReason,
    this.sessionId,
    this.requestId,
    this.titleKey,
    this.runId,
    this.runStep,
    this.evidenceLog,
    this.evidenceDiffItem,
  });

  final String id;

  /// Where it came from: `explicit`, or — projected — `question`, `plan`, `permission`.
  final String source;
  final String title;
  final String? context;
  final List<DecisionQuestionItem> questions;

  /// The session that backs it, when one does — the evidence a tap opens.
  final String? evidenceSessionId;

  /// `run`, `item`, `session` or nothing — the groups of the box (D-15, D-25).
  final String? blocks;
  final DateTime? deadline;
  final DecisionStatus status;
  final bool answeredByDeadline;

  /// `web` or `mobile`.
  final String? answeredFrom;
  final DateTime? answeredAt;
  final String? closedReason;
  final DateTime createdAt;

  /// The live session of a projected request; `null` on an opened decision.
  final String? sessionId;

  /// The request a projected decision is.
  final String? requestId;

  /// The title as a key, when the backend opened it (plan 34, D-41).
  final DecisionKey? titleKey;

  /// The run a decision of a workflow belongs to — where its log and its diff are read.
  final String? runId;

  /// The step of the run that opened it — what "see in the flow" draws in relief (plan 36, B-29).
  final String? runStep;

  /// The log of a verification, and the batch whose diff, that back it (plan 34, S-209).
  final String? evidenceLog;
  final int? evidenceDiffItem;

  /// Whether this is a pending request of a session rather than a decision of the box.
  bool get isProjected => sessionId != null && requestId != null;

  bool get isOpen => status == DecisionStatus.open;

  @override
  List<Object?> get props => <Object?>[
    id,
    source,
    title,
    context,
    questions,
    evidenceSessionId,
    blocks,
    deadline,
    status,
    answeredByDeadline,
    answeredFrom,
    answeredAt,
    closedReason,
    createdAt,
    sessionId,
    requestId,
    titleKey,
    runId,
    runStep,
    evidenceLog,
    evidenceDiffItem,
  ];
}

/// The box: what waits, in the server's order, and how many.
class DecisionBox extends Equatable {
  const DecisionBox({required this.items, required this.open});

  final List<DecisionItem> items;
  final int open;

  @override
  List<Object?> get props => <Object?>[items, open];
}
