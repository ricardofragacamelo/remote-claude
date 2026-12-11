/// The draft of a decision card on the phone, and what it sends (plan 31, B-18).
library;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:remote_claude/features/decision/domain/entities/decision_item.dart';
import 'package:remote_claude/features/decision/presentation/decision_answers.dart';
import 'package:remote_claude/features/decision/presentation/providers/decision_answer_controller.dart';
import 'package:remote_claude/l10n/generated/app_localizations.dart';

const DecisionQuestionItem _multi = DecisionQuestionItem(
  id: 'q1',
  prompt: 'Which?',
  kind: DecisionQuestionKind.multi,
  options: <DecisionOptionItem>[
    DecisionOptionItem(id: 'a', label: 'A'),
    DecisionOptionItem(id: 'b', label: 'B', consequence: 'deploys'),
  ],
  allowOther: true,
);

const DecisionQuestionItem _single = DecisionQuestionItem(
  id: 'q2',
  prompt: 'One?',
  kind: DecisionQuestionKind.single,
  options: <DecisionOptionItem>[
    DecisionOptionItem(id: 'fix', label: 'Fix', needsText: true, prefill: 'retry'),
    DecisionOptionItem(id: 'skip', label: 'Skip'),
  ],
  allowOther: true,
);

void main() {
  late AppLocalizations l10n;

  setUpAll(() async {
    l10n = await AppLocalizations.delegate.load(const Locale('en'));
  });

  test('a multi toggles; a single replaces and drops the free answer', () {
    DecisionDraft draft = choose(const DecisionDraft(), _multi, 'a');
    draft = choose(draft, _multi, 'b');
    expect(draft.selected['q1'], <String>['a', 'b']);
    expect(choose(draft, _multi, 'a').selected['q1'], <String>['b']);

    final DecisionDraft other = withOther(const DecisionDraft(), _single, 'mine');
    expect(choose(other, _single, 'skip').other.containsKey('q2'), isFalse);
    expect(
      withOther(choose(const DecisionDraft(), _single, 'skip'), _single, 'x').selected['q2'],
      isEmpty,
    );
    expect(
      withOther(choose(const DecisionDraft(), _multi, 'a'), _multi, 'x').selected['q1'],
      <String>['a'],
    );
    expect(
      withOther(choose(const DecisionDraft(), _single, 'skip'), _single, '').selected['q2'],
      <String>['skip'],
    );
  });

  test('a text is asked where needed, starts from the prefill, and counts toward complete', () {
    final DecisionDraft fix = choose(const DecisionDraft(), _single, 'fix');
    expect(needsText(_single, fix), isTrue);
    expect(textOf(_single, fix), 'retry');
    expect(isAnswered(_single, typed(fix, 'q2', ' ')), isFalse);
    expect(textOf(_single, choose(const DecisionDraft(), _single, 'skip')), '');
    expect(
      isAnswered(
        const DecisionQuestionItem(id: 'u', prompt: '?', kind: DecisionQuestionKind.unknown),
        fix,
      ),
      isFalse,
    );
    expect(isAnswered(_multi, withOther(const DecisionDraft(), _multi, 'mine')), isTrue);

    final DecisionItem decision = DecisionItem(
      id: 'd',
      source: 'explicit',
      title: 't',
      status: DecisionStatus.open,
      createdAt: _when,
      questions: const <DecisionQuestionItem>[
        _single,
        DecisionQuestionItem(id: 'q3', prompt: 'Words?', kind: DecisionQuestionKind.text),
      ],
    );
    final DecisionDraft complete = typed(fix, 'q3', 'go');
    expect(isComplete(decision, complete), isTrue);
    expect(answersOf(decision, complete), const <DecisionAnswerItem>[
      DecisionAnswerItem(questionId: 'q2', selected: <String>['fix'], text: 'retry'),
      DecisionAnswerItem(questionId: 'q3', text: 'go'),
    ]);
  });

  test('the words of the choices, the confidence and how a decision ended', () {
    expect(
      choicesOf(
        const DecisionQuestionItem(id: 'c', prompt: '?', kind: DecisionQuestionKind.confirm),
        l10n,
      ).map(((String, String, String?) choice) => choice.$1),
      <String>['yes', 'no'],
    );
    // What an option sets in motion, said in the card's words (plan 34, S-209).
    expect(choicesOf(_multi, l10n).last.$3, l10n.decisionsCardConsequence('deploys'));
    expect(confidenceOf(l10n, 'high'), l10n.decisionsCardConfidenceHigh);
    expect(confidenceOf(l10n, 'medium'), l10n.decisionsCardConfidenceMedium);
    expect(confidenceOf(l10n, 'weird'), l10n.decisionsCardConfidenceLow);

    DecisionItem ended(DecisionStatus status) => DecisionItem(
      id: 'd',
      source: 'explicit',
      title: 't',
      status: status,
      createdAt: _when,
      answeredByDeadline: true,
    );
    expect(endOfDecision(ended(DecisionStatus.open)), isNull);
    expect(endOfDecision(ended(DecisionStatus.answered)), isA<DecisionAnswered>());
    expect((endOfDecision(ended(DecisionStatus.cancelled))! as DecisionGone).reason, 'cancelled');
    expect((endOfDecision(ended(DecisionStatus.expired))! as DecisionGone).reason, 'expired');
    expect((endOfDecision(ended(DecisionStatus.superseded))! as DecisionGone).reason, 'superseded');
    expect(ended(DecisionStatus.open), ended(DecisionStatus.open));
    expect(const DecisionDraft(step: 1).copyWith(), const DecisionDraft(step: 1));
    expect(const DecisionAnswering().copyWith(sending: true).sending, isTrue);
    expect(_single.recommendation, isNull);
    expect(const DecisionBox(items: <DecisionItem>[], open: 0).props, hasLength(2));
    expect(_single, _single);
    expect(
      _single.options.first,
      const DecisionOptionItem(id: 'fix', label: 'Fix', needsText: true, prefill: 'retry'),
    );
    expect(
      const DecisionRecommendationItem(why: 'w', confidence: 'low'),
      const DecisionRecommendationItem(why: 'w', confidence: 'low'),
    );
    expect(const DecisionAnswerItem(questionId: 'q'), const DecisionAnswerItem(questionId: 'q'));
    // Equatable reads `props` for the hash: each entity says what it is made of.
    for (final Object entity in <Object>[
      _single,
      _single.options.first,
      const DecisionRecommendationItem(why: 'w', confidence: 'low'),
      const DecisionAnswerItem(questionId: 'q'),
    ]) {
      expect(entity.hashCode, isA<int>());
    }
    expect(
      const DecisionRecommendationItem(
        why: 'w',
        confidence: 'low',
        options: <String>['a'],
      ).names('a'),
      isTrue,
    );
  });
}

final DateTime _when = DateTime.utc(2026, 12, 6);
