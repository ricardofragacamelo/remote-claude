import { describe, expect, it } from 'vitest';

import {
  DecisionAnswerInvalidError,
  DecisionInvalidError,
  LIST_ANSWERS,
  recommendedAnswer,
  recommendedAnswers,
  validateDecision,
  validateDecisionAnswer,
} from '@domain/decision';
import type { DecisionAnswer, DecisionAnswerRule, DecisionOpeningRule } from '@domain/decision';
import {
  anOpening,
  aQuestion,
  DECISION_NOW,
  recommending,
} from '../../../support/builders/decision.builder';

const list = (items: string[] = ['fase 1', 'fase 2']) => aQuestion('list', { items, itemsMax: 50 });

function openingRules(question: ReturnType<typeof aQuestion>): DecisionOpeningRule[] {
  try {
    validateDecision(anOpening({ questions: [question] }), DECISION_NOW);
    return [];
  } catch (error) {
    expect(error).toBeInstanceOf(DecisionInvalidError);
    return (error as DecisionInvalidError).problems.map((problem) => problem.rule);
  }
}

function answerRules(answer: Partial<DecisionAnswer>): DecisionAnswerRule[] {
  try {
    validateDecisionAnswer(
      [list()],
      [{ questionId: 'q1', selected: [], text: null, other: null, ...answer }],
    );
    return [];
  } catch (error) {
    expect(error).toBeInstanceOf(DecisionAnswerInvalidError);
    return (error as DecisionAnswerInvalidError).problems.map((problem) => problem.rule);
  }
}

describe('the list question — plan 34, B-08, D-31', () => {
  it('opens with the proposed list, empty or not, and up to the ceiling — S-36', () => {
    expect(openingRules(list())).toEqual([]);
    expect(openingRules(list([]))).toEqual([]);
    expect(openingRules(list(Array.from({ length: 51 }, (_, i) => String(i))))).toEqual([
      'itemsCount',
    ]);
    expect(openingRules(aQuestion('single', { items: ['x'] }))).toEqual(['itemsNotAsked']);
    expect(openingRules(aQuestion('list', { options: aQuestion('single').options }))).toEqual([
      'optionsNotAsked',
    ]);
  });

  it('is never answered by a recommendation, in any profile — S-37, D-08', () => {
    const recommended = aQuestion('list', {
      items: ['a'],
      recommendation: recommending({ text: 'a' }),
    });

    expect(recommendedAnswer(recommended)).toBeNull();
    expect(recommendedAnswers([recommended])).toBeNull();
    expect(openingRules(recommended)).toEqual(['recommendationNotFit']);
    expect(
      openingRules({ ...recommended, recommendation: recommending({ option: 'approve' }) }),
    ).toEqual(['recommendationUnknownOption']);
  });

  it('is approved with the list as edited, or rejected with none — S-34, S-35', () => {
    expect(LIST_ANSWERS).toEqual(['approve', 'reject']);
    expect(answerRules({ selected: ['approve'], items: ['fase 2', 'fase 1 renomeada'] })).toEqual(
      [],
    );
    expect(answerRules({ selected: ['reject'] })).toEqual([]);
  });

  it('refuses an answer that is neither, or that carries what it should not', () => {
    expect(answerRules({ selected: [] })).toEqual(['listChoice']);
    expect(answerRules({ selected: ['approve', 'reject'] })).toEqual(['listChoice']);
    expect(answerRules({ selected: ['maybe'] })).toEqual(['listChoice']);
    expect(answerRules({ selected: ['approve'] })).toEqual(['itemsRequired']);
    expect(answerRules({ selected: ['approve'], items: [] })).toEqual(['itemsCount']);
    expect(
      answerRules({ selected: ['approve'], items: Array.from({ length: 51 }, () => 'x') }),
    ).toEqual(['itemsCount']);
    expect(answerRules({ selected: ['approve'], items: ['  '] })).toEqual(['itemBlank']);
    expect(answerRules({ selected: ['approve'], items: ['x'.repeat(2_001)] })).toEqual([
      'itemTooLong',
    ]);
    expect(answerRules({ selected: ['reject'], items: ['x'] })).toEqual(['itemsNotAsked']);
    expect(answerRules({ selected: ['reject'], text: 't', other: 'o' })).toEqual([
      'textNotAsked',
      'otherNotAllowed',
    ]);
  });

  it('refuses a list in the answer of another kind of question', () => {
    expect(() =>
      validateDecisionAnswer(
        [aQuestion('single')],
        [{ questionId: 'q1', selected: ['a'], text: null, other: null, items: ['x'] }],
      ),
    ).toThrow(DecisionAnswerInvalidError);
  });
});
