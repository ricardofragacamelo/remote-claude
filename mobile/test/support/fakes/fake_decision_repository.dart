/// A decision repository a test drives: the box, one decision, the answers it was sent.
library;

import 'dart:async';

import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/domain/repositories/decision_repository.dart';

/// Answers what the test set, and records what it was asked.
class FakeDecisionRepository implements DecisionRepository {
  /// What the box answers.
  DecisionBox box = const DecisionBox(items: <DecisionItem>[], open: 0);

  /// What each decision answers, by id.
  final Map<String, DecisionItem> decisions = <String, DecisionItem>{};

  /// What an answer comes back as, or throws, by id; absent, the decision answered from here.
  final Map<String, Object> answerOutcomes = <String, Object>{};

  /// Every answer sent, as `(id, answers)`.
  final List<(String, List<DecisionAnswerItem>)> answers = <(String, List<DecisionAnswerItem>)>[];

  /// Every decision marked seen.
  final List<String> seenIds = <String>[];

  /// What the next read of the box throws, while set.
  Object? failure;

  /// Held open while a test looks at the loading state.
  Completer<void>? gate;

  @override
  Future<DecisionBox> open() async {
    await gate?.future;
    final Object? thrown = failure;
    if (thrown != null) {
      throw thrown;
    }
    return box;
  }

  @override
  Future<DecisionItem> one(String id) async {
    await gate?.future;
    return decisions[id] ??
        (throw const ServerFailure(
          code: 'DECISION_NOT_FOUND',
          messageKey: 'decision.error.notFound',
          traceId: 't',
        ));
  }

  @override
  Future<DecisionItem> answer(String id, List<DecisionAnswerItem> given) async {
    answers.add((id, given));
    final Object? outcome = answerOutcomes[id];
    if (outcome is DecisionItem) {
      return outcome;
    }
    if (outcome != null) {
      throw outcome;
    }
    final DecisionItem? current = decisions[id];
    return DecisionItem(
      id: id,
      source: current?.source ?? 'explicit',
      title: current?.title ?? id,
      status: DecisionStatus.answered,
      createdAt: current?.createdAt ?? DateTime.utc(2026, 12, 6),
      answeredFrom: 'mobile',
      answeredAt: DateTime.utc(2026, 12, 6, 12),
    );
  }

  @override
  Future<void> seen(String id) async => seenIds.add(id);
}
