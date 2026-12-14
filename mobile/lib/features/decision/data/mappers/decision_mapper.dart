/// Reads the box's bodies and frames as the app's entities — the generated `Decision` is the wire,
/// kept out of the domain like every other mapper of the app. A decision this build cannot read is
/// dropped, never the whole box.
library;

import 'package:remote_claude/core/network/contracts/protocol.g.dart' as wire;
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';

/// [body] — `GET /decisions` — as the box, or `null` when it is not one this build can read.
DecisionBox? decisionBoxFrom(Object? body) {
  if (body is! Map<String, Object?>) {
    return null;
  }

  try {
    final wire.DecisionPagePayload page = wire.DecisionPagePayload.fromJson(body);
    return DecisionBox(
      items: <DecisionItem>[for (final wire.Decision decision in page.items) ?_itemFrom(decision)],
      open: page.open,
    );
  } on TypeError {
    return null;
  }
}

/// [body] — one decision, of a route or a frame — or `null` when it is not one.
DecisionItem? decisionFrom(Object? body) {
  if (body is! Map<String, Object?>) {
    return null;
  }

  try {
    return _itemFrom(wire.Decision.fromJson(body));
  } on TypeError {
    return null;
  }
}

DecisionItem? _itemFrom(wire.Decision decision) {
  final DateTime? createdAt = DateTime.tryParse(decision.createdAt);
  final DecisionStatus? status = _statusOf(decision.status);

  if (createdAt == null || status == null) {
    return null;
  }

  return DecisionItem(
    id: decision.id,
    source: decision.source,
    title: decision.title,
    context: decision.context,
    questions: <DecisionQuestionItem>[
      for (final wire.DecisionQuestion question in decision.questions) _questionFrom(question),
    ],
    evidenceSessionId: _sessionOf(decision.evidence),
    blocks: decision.blocks,
    deadline: _instant(decision.deadline),
    status: status,
    answeredByDeadline: decision.answeredBy == 'deadline',
    answeredFrom: decision.answeredFrom,
    answeredAt: _instant(decision.answeredAt),
    closedReason: decision.closedReason,
    createdAt: createdAt.toUtc(),
    sessionId: decision.session,
    requestId: decision.permissionRequestId,
    titleKey: _keyOf(decision.titleKey, decision.titleParams),
    runId: decision.source == 'workflow' ? _text(decision.sourceRef?['runId']) : null,
    runStep: decision.source == 'workflow' ? _text(decision.sourceRef?['step']) : null,
    evidenceLog: _evidence(decision.evidence, 'verification'),
    evidenceDiffItem: int.tryParse(_evidence(decision.evidence, 'diff') ?? ''),
  );
}

String? _text(Object? value) => value is String ? value : null;

/// A text the backend wrote as a key, with its parameters — `null` when it wrote the text itself.
DecisionKey? _keyOf(String? key, Map<String, Object?>? params) => key == null || key.isEmpty
    ? null
    : DecisionKey(key, <String, String>{
        for (final MapEntry<String, Object?> entry in (params ?? const <String, Object?>{}).entries)
          if (entry.value != null) entry.key: '${entry.value}',
      });

/// The `ref` of the first evidence of [kind].
String? _evidence(List<wire.DecisionEvidenceItem> evidence, String kind) {
  for (final wire.DecisionEvidenceItem item in evidence) {
    if (item.kind == kind) {
      return item.ref;
    }
  }
  return null;
}

DecisionQuestionItem _questionFrom(wire.DecisionQuestion question) {
  final wire.DecisionQuestionRecommendation? recommendation = question.recommendation;

  return DecisionQuestionItem(
    id: question.id,
    prompt: question.prompt,
    kind: switch (question.kind) {
      'single' => DecisionQuestionKind.single,
      'multi' => DecisionQuestionKind.multi,
      'confirm' => DecisionQuestionKind.confirm,
      'text' => DecisionQuestionKind.text,
      'list' => DecisionQuestionKind.list,
      _ => DecisionQuestionKind.unknown,
    },
    promptKey: _keyOf(question.promptKey, question.promptParams),
    items: question.items ?? const <String>[],
    itemsNotice: question.itemsNotice,
    itemsMax: question.itemsMax,
    options: <DecisionOptionItem>[
      for (final wire.DecisionQuestionOptionsItem option in question.options)
        DecisionOptionItem(
          id: option.id,
          label: option.label,
          description: option.description,
          consequence: option.consequence,
          needsText: option.needsText,
          prefill: option.prefill,
          labelKey: option.labelKey,
          consequenceKey: option.consequenceKey,
        ),
    ],
    allowOther: question.allowOther,
    recommendation: recommendation == null
        ? null
        : DecisionRecommendationItem(
            option: recommendation.option,
            options: recommendation.options ?? const <String>[],
            text: recommendation.text,
            why: recommendation.why,
            confidence: recommendation.confidence,
          ),
  );
}

/// The session the evidence names, when it names one.
String? _sessionOf(List<wire.DecisionEvidenceItem> evidence) {
  for (final wire.DecisionEvidenceItem item in evidence) {
    if (item.kind == 'session') {
      return item.ref;
    }
  }
  return null;
}

DecisionStatus? _statusOf(String status) => switch (status) {
  'open' => DecisionStatus.open,
  'answered' => DecisionStatus.answered,
  'superseded' => DecisionStatus.superseded,
  'cancelled' => DecisionStatus.cancelled,
  'expired' => DecisionStatus.expired,
  _ => null,
};

DateTime? _instant(String? value) => value == null ? null : DateTime.tryParse(value)?.toUtc();

/// The answers of a card as the body of `POST /decisions/:id/answer`.
Map<String, Object?> answerBodyOf(List<DecisionAnswerItem> answers) => <String, Object?>{
  'answers': <Map<String, Object?>>[
    for (final DecisionAnswerItem answer in answers)
      <String, Object?>{
        'questionId': answer.questionId,
        'selected': answer.selected,
        'text': ?answer.text,
        'other': ?answer.other,
        'items': ?answer.items,
      },
  ],
};
