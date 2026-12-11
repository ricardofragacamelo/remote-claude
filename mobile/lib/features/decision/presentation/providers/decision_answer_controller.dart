/// Answering one decision from the app (plan 31, B-18): the draft, kept outside the card so leaving
/// and coming back keeps it, and how the last answer ended.
library;

import 'package:equatable/equatable.dart';
import 'package:remote_claude/core/error/failure.dart';
import 'package:remote_claude/features/decision/decision_providers.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/presentation/providers/decision_box_controller.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

part 'decision_answer_controller.g.dart';

/// What was chosen so far on a card, by question.
class DecisionDraft extends Equatable {
  const DecisionDraft({
    this.selected = const <String, List<String>>{},
    this.text = const <String, String>{},
    this.other = const <String, String>{},
    this.step = 0,
    this.items = const <String, List<String>>{},
  });

  final Map<String, List<String>> selected;
  final Map<String, String> text;
  final Map<String, String> other;

  /// The list of a `list` question as edited so far — its proposal until touched (plan 34).
  final Map<String, List<String>> items;

  /// Which question is on screen — one per step.
  final int step;

  DecisionDraft copyWith({
    Map<String, List<String>>? selected,
    Map<String, String>? text,
    Map<String, String>? other,
    int? step,
    Map<String, List<String>>? items,
  }) => DecisionDraft(
    selected: selected ?? this.selected,
    text: text ?? this.text,
    other: other ?? this.other,
    step: step ?? this.step,
    items: items ?? this.items,
  );

  @override
  List<Object?> get props => <Object?>[selected, text, other, step, items];
}

/// How the last answer from this phone ended.
sealed class DecisionEnd {
  const DecisionEnd();
}

/// It went — or had gone already, from here or another screen of the same person (D-16).
final class DecisionAnswered extends DecisionEnd {
  const DecisionAnswered({this.from, this.at, this.byDeadline = false});

  final String? from;
  final DateTime? at;
  final bool byDeadline;
}

/// It stopped waiting before the answer arrived: withdrawn, cancelled, expired.
final class DecisionGone extends DecisionEnd {
  const DecisionGone(this.reason);

  final String reason;
}

/// The answer did not go: the network, the server, a device that may not decide.
final class DecisionFailed extends DecisionEnd {
  const DecisionFailed(this.failure);

  final Failure failure;
}

/// The state of one card.
class DecisionAnswering extends Equatable {
  const DecisionAnswering({this.draft = const DecisionDraft(), this.sending = false, this.end});

  final DecisionDraft draft;
  final bool sending;
  final DecisionEnd? end;

  DecisionAnswering copyWith({DecisionDraft? draft, bool? sending, DecisionEnd? end}) =>
      DecisionAnswering(draft: draft ?? this.draft, sending: sending ?? this.sending, end: end);

  @override
  List<Object?> get props => <Object?>[draft, sending, end];
}

/// The card of [decisionId] — kept alive for as long as the app runs, so a draft survives leaving.
@Riverpod(keepAlive: true)
class DecisionAnswerController extends _$DecisionAnswerController {
  @override
  DecisionAnswering build(String decisionId) => const DecisionAnswering();

  /// What was chosen so far.
  void update(DecisionDraft draft) => state = state.copyWith(draft: draft, end: state.end);

  /// Sends the answers.
  Future<void> answer(List<DecisionAnswerItem> answers) async {
    if (state.sending) {
      return;
    }
    state = state.copyWith(sending: true, end: state.end);

    try {
      final DecisionItem answered = await ref
          .read(decisionRepositoryProvider)
          .answer(decisionId, answers);
      ref.read(decisionBoxControllerProvider.notifier).answered(answered);
      state = DecisionAnswering(
        end: DecisionAnswered(
          from: answered.answeredFrom,
          at: answered.answeredAt,
          byDeadline: answered.answeredByDeadline,
        ),
      );
    } on Object catch (error) {
      final DecisionEnd end = endOf(asFailure(error));
      state = DecisionAnswering(
        draft: end is DecisionFailed ? state.draft : const DecisionDraft(),
        end: end,
      );
    }
  }
}

/// The end a refusal stands for.
DecisionEnd endOf(Failure failure) => switch (failure.code) {
  'DECISION_ALREADY_ANSWERED' => DecisionAnswered(
    from: failure.params['answeredFrom'],
    at: DateTime.tryParse(failure.params['answeredAt'] ?? '')?.toUtc(),
    byDeadline: failure.params['answeredBy'] == 'deadline',
  ),
  'DECISION_GONE' => DecisionGone(failure.params['reason'] ?? 'superseded'),
  _ => DecisionFailed(failure),
};
