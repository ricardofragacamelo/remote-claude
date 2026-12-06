import { describe, expect, it } from 'vitest';

import { DecisionAnswerInvalidError, validateDecisionAnswer } from '@domain/decision';
import type { DecisionAnswer, DecisionAnswerRule, DecisionQuestion } from '@domain/decision';
import { anOption, aQuestion } from '../../../support/builders/decision.builder';

/** An answer with the fields a test does not care about defaulted. */
function answer(questionId: string, fields: Partial<DecisionAnswer> = {}): DecisionAnswer {
  return { questionId, selected: [], text: null, other: null, ...fields };
}

/** The rules broken, or none. */
function rulesOf(questions: readonly DecisionQuestion[], answers: readonly DecisionAnswer[]) {
  try {
    validateDecisionAnswer(questions, answers);
    return [] as DecisionAnswerRule[];
  } catch (error) {
    expect(error).toBeInstanceOf(DecisionAnswerInvalidError);
    return (error as DecisionAnswerInvalidError).problems.map((problem) => problem.rule);
  }
}

const single = aQuestion('single');
const multi = aQuestion('multi');
const confirm = aQuestion('confirm');
const text = aQuestion('text');

describe('validateDecisionAnswer — does it fit the question? (plan 31, B-04)', () => {
  it('refuses two choices on a single one — S-09', () => {
    expect(rulesOf([single], [answer('q1', { selected: ['a', 'b'] })])).toEqual(['singleChoice']);
    expect(rulesOf([single], [answer('q1', { selected: ['b'] })])).toEqual([]);
  });

  it('refuses an empty multi, and accepts every option — S-10', () => {
    expect(rulesOf([multi], [answer('q1')])).toEqual(['emptyChoice']);
    expect(rulesOf([multi], [answer('q1', { selected: ['a', 'b', 'c'] })])).toEqual([]);
  });

  it('takes only yes or no on a confirm, and nothing else with it — S-11', () => {
    expect(rulesOf([confirm], [answer('q1', { selected: ['yes'] })])).toEqual([]);
    expect(rulesOf([confirm], [answer('q1', { selected: ['no'] })])).toEqual([]);
    expect(rulesOf([confirm], [answer('q1', { selected: ['maybe'] })])).toEqual(['confirmChoice']);
    expect(rulesOf([confirm], [answer('q1', { selected: ['yes', 'no'] })])).toEqual([
      'confirmChoice',
    ]);
    expect(rulesOf([confirm], [answer('q1')])).toEqual(['confirmChoice']);
    expect(
      rulesOf([confirm], [answer('q1', { selected: ['yes'], text: 'why', other: 'x' })]),
    ).toEqual(['textNotAsked', 'otherNotAllowed']);
  });

  it('refuses a text blank after trim or one past 20 000, and accepts 20 000 — S-12', () => {
    expect(rulesOf([text], [answer('q1', { text: '   ' })])).toEqual(['textBlank']);
    expect(rulesOf([text], [answer('q1')])).toEqual(['textRequired']);
    expect(rulesOf([text], [answer('q1', { text: 'x'.repeat(20_000) })])).toEqual([]);
    expect(rulesOf([text], [answer('q1', { text: 'x'.repeat(20_001) })])).toEqual(['textTooLong']);
    expect(rulesOf([text], [answer('q1', { text: 'ok', selected: ['a'], other: 'x' })])).toEqual([
      'unknownOption',
      'otherNotAllowed',
    ]);
  });

  it('asks a text of an option that needs one, keeps the prefill as sent, and none elsewhere — S-13', () => {
    const remediation = aQuestion('single', {
      options: [anOption('fix', { needsText: true, prefill: 'retry the step' }), anOption('skip')],
    });

    expect(rulesOf([remediation], [answer('q1', { selected: ['fix'] })])).toEqual(['textRequired']);
    expect(
      rulesOf([remediation], [answer('q1', { selected: ['fix'], text: 'x'.repeat(20_001) })]),
    ).toEqual(['textTooLong']);
    expect(
      validateDecisionAnswer(
        [remediation],
        [answer('q1', { selected: ['fix'], text: 'retry the step' })],
      ),
    ).toEqual([answer('q1', { selected: ['fix'], text: 'retry the step' })]);
    expect(rulesOf([remediation], [answer('q1', { selected: ['skip'], text: 'why' })])).toEqual([
      'textNotAsked',
    ]);
  });

  it('accepts "Other" where allowed, refuses it elsewhere, blank or too long — S-14', () => {
    const open = aQuestion('single', { allowOther: true });

    expect(rulesOf([open], [answer('q1', { other: 'my way' })])).toEqual([]);
    expect(rulesOf([single], [answer('q1', { other: 'my way' })])).toEqual(
      ['emptyChoice', 'otherNotAllowed'].slice(1),
    );
    expect(rulesOf([open], [answer('q1', { other: ' ' })])).toEqual(['otherBlank']);
    expect(rulesOf([open], [answer('q1', { other: 'x'.repeat(2_001) })])).toEqual(['otherTooLong']);
    expect(rulesOf([open], [answer('q1', { selected: ['a'], other: 'mine' })])).toEqual([
      'singleChoice',
    ]);
  });

  it('refuses an unknown option, a repeated option, an unknown or repeated question, one unanswered', () => {
    expect(rulesOf([multi], [answer('q1', { selected: ['z', 'a', 'a'] })])).toEqual([
      'unknownOption',
      'repeatedOption',
    ]);
    expect(
      rulesOf(
        [single, aQuestion('confirm', { id: 'q2' })],
        [answer('q1', { selected: ['a'] }), answer('q1', { selected: ['b'] }), answer('q9')],
      ),
    ).toEqual(['repeatedQuestion', 'unknownQuestion', 'unanswered']);
  });

  it('returns the answers in the order of the questions', () => {
    const second = aQuestion('confirm', { id: 'q2' });
    const given = [answer('q2', { selected: ['no'] }), answer('q1', { selected: ['c'] })];

    expect(validateDecisionAnswer([single, second], given).map((one) => one.questionId)).toEqual([
      'q1',
      'q2',
    ]);
  });

  it('says the rule and the question in details, never the text typed', () => {
    try {
      validateDecisionAnswer([text], [answer('q1', { text: ' ' })]);
      expect.unreachable();
    } catch (error) {
      const invalid = error as DecisionAnswerInvalidError;
      expect(invalid.code).toBe('DECISION_ANSWER_INVALID');
      expect(invalid.messageKey).toBe('decision.error.answerInvalid');
      expect(invalid.details).toEqual([{ field: 'answers.q1', rule: 'textBlank' }]);
      expect(invalid.message).toBe('decision answer refused: textBlank@q1');
    }
  });
});
