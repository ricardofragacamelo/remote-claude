import { describe, expect, it } from 'vitest';

import { DecisionInvalidError, validateDecision } from '@domain/decision';
import type { DecisionOpening, DecisionOpeningRule } from '@domain/decision';
import {
  DECISION_NOW,
  anOpening,
  anOption,
  aQuestion,
  recommending,
} from '../../../support/builders/decision.builder';

/** The rules an opening broke, or none. */
function rulesOf(opening: DecisionOpening, now: Date = DECISION_NOW): DecisionOpeningRule[] {
  try {
    validateDecision(opening, now);
    return [];
  } catch (error) {
    expect(error).toBeInstanceOf(DecisionInvalidError);
    return (error as DecisionInvalidError).problems.map((problem) => problem.rule);
  }
}

const inAMinute = new Date(DECISION_NOW.getTime() + 60_000);

describe('validateDecision — what can be drawn (plan 31, B-04)', () => {
  it('opens one single question of three options recommending the second — S-06', () => {
    expect(rulesOf(anOpening())).toEqual([]);
  });

  it('refuses a recommendation naming an option that is not there — S-07', () => {
    const opening = anOpening({
      questions: [aQuestion('single', { recommendation: recommending({ option: 'z' }) })],
    });

    expect(rulesOf(opening)).toEqual(['recommendationUnknownOption']);
  });

  it('opens 1 and 4 questions and refuses 0 and 5 — S-08', () => {
    const questions = (n: number) =>
      Array.from({ length: n }, (_, index) => aQuestion('confirm', { id: `q${String(index)}` }));

    expect(rulesOf(anOpening({ questions: questions(1) }))).toEqual([]);
    expect(rulesOf(anOpening({ questions: questions(4) }))).toEqual([]);
    expect(rulesOf(anOpening({ questions: questions(0) }))).toEqual(['questionCount']);
    expect(rulesOf(anOpening({ questions: questions(5) }))).toEqual(['questionCount']);
  });

  it('opens 2 and 4 options and refuses 1 and 5; confirm and text take none — S-08', () => {
    const options = (n: number) =>
      Array.from({ length: n }, (_, index) => anOption(`o${String(index)}`));
    const opening = (kind: 'single' | 'multi', n: number) =>
      anOpening({ questions: [aQuestion(kind, { options: options(n) })] });

    expect(rulesOf(opening('single', 2))).toEqual([]);
    expect(rulesOf(opening('multi', 4))).toEqual([]);
    expect(rulesOf(opening('single', 1))).toEqual(['optionCount']);
    expect(rulesOf(opening('multi', 5))).toEqual(['optionCount']);
    expect(
      rulesOf(anOpening({ questions: [aQuestion('confirm', { options: [anOption('a')] })] })),
    ).toEqual(['optionsNotAsked']);
  });

  it('refuses blank ids, labels, prompts, a repeated question and a repeated option', () => {
    const opening = anOpening({
      questions: [
        aQuestion('single', {
          id: '',
          prompt: '  ',
          options: [anOption(' '), anOption('a', { label: '' }), anOption('a')],
        }),
        aQuestion('text', { id: 'q2' }),
        aQuestion('text', { id: 'q2' }),
      ],
    });

    expect(rulesOf(opening)).toEqual([
      'questionIdBlank',
      'promptBlank',
      'optionIdBlank',
      'optionRepeated',
      'labelBlank',
      'questionRepeated',
    ]);
  });

  it('refuses a blank title or key, a title or context too long, too much evidence, `blocks: session`', () => {
    expect(
      rulesOf(
        anOpening({
          idempotencyKey: ' ',
          title: '',
          blocks: 'session',
          evidence: Array.from({ length: 21 }, () => ({ kind: 'log', ref: 'x' })),
        }),
      ),
    ).toEqual(['idempotencyKeyBlank', 'titleBlank', 'evidenceCount', 'blocksSession']);
    expect(rulesOf(anOpening({ title: 'x'.repeat(301), context: 'y'.repeat(20_001) }))).toEqual([
      'titleTooLong',
      'contextTooLong',
    ]);
    expect(rulesOf(anOpening({ title: 'x'.repeat(300), context: 'y'.repeat(20_000) }))).toEqual([]);
  });

  it('refuses a deadline in the past, accepts one a minute ahead — S-19', () => {
    expect(rulesOf(anOpening({ deadline: DECISION_NOW, onDeadline: 'stop' }))).toEqual([
      'deadlinePast',
    ]);
    expect(rulesOf(anOpening({ deadline: inAMinute, onDeadline: 'stop' }))).toEqual([]);
  });

  it('refuses a deadline without what it does, and what it does without a deadline', () => {
    expect(rulesOf(anOpening({ deadline: inAMinute, onDeadline: null }))).toEqual([
      'deadlineWithoutOnDeadline',
    ]);
    expect(rulesOf(anOpening({ deadline: null, onDeadline: 'stop' }))).toEqual([
      'onDeadlineWithoutDeadline',
    ]);
  });

  it('refuses `recommended` on a decision not totally recommended — S-17, S-99', () => {
    const partly = anOpening({
      deadline: inAMinute,
      onDeadline: 'recommended',
      questions: [
        aQuestion('confirm', { id: 'q1', recommendation: recommending({ option: 'yes' }) }),
        aQuestion('confirm', { id: 'q2' }),
      ],
    });
    const wholly = anOpening({
      deadline: inAMinute,
      onDeadline: 'recommended',
      questions: [
        aQuestion('confirm', { id: 'q1', recommendation: recommending({ option: 'yes' }) }),
        aQuestion('confirm', { id: 'q2', recommendation: recommending({ option: 'no' }) }),
      ],
    });

    expect(rulesOf(partly)).toEqual(['notFullyRecommended']);
    expect(rulesOf(wholly)).toEqual([]);
  });

  it('refuses a recommendation that does not fit its kind — S-99', () => {
    const fit = (question: ReturnType<typeof aQuestion>) =>
      rulesOf(anOpening({ questions: [question] }));

    expect(
      fit(aQuestion('confirm', { recommendation: recommending({ option: 'maybe' }) })),
    ).toEqual(['recommendationNotFit']);
    expect(fit(aQuestion('text', { recommendation: recommending({ text: ' ' }) }))).toEqual([
      'recommendationNotFit',
    ]);
    expect(
      fit(aQuestion('text', { recommendation: recommending({ text: 'x'.repeat(20_001) }) })),
    ).toEqual(['recommendationNotFit']);
    expect(
      fit(aQuestion('single', { recommendation: recommending({ option: 'a', options: ['a'] }) })),
    ).toEqual(['recommendationNotFit']);
    expect(
      fit(aQuestion('multi', { recommendation: recommending({ options: ['a'], option: 'a' }) })),
    ).toEqual(['recommendationNotFit']);
    expect(
      fit(aQuestion('multi', { recommendation: recommending({ options: ['a', 'z'] }) })),
    ).toEqual(['recommendationUnknownOption']);
    expect(fit(aQuestion('multi', { recommendation: recommending({ options: [] }) }))).toEqual([
      'recommendationNotFit',
    ]);
    expect(
      fit(aQuestion('multi', { recommendation: recommending({ options: ['a', 'c'] }) })),
    ).toEqual([]);
    expect(fit(aQuestion('text', { recommendation: recommending({ text: 'do it' }) }))).toEqual([]);
  });

  it('refuses recommending an option that needs a text with no text and no prefill', () => {
    const question = aQuestion('single', {
      options: [anOption('a', { needsText: true }), anOption('b')],
      recommendation: recommending({ option: 'a' }),
    });
    const prefilled = aQuestion('single', {
      options: [anOption('a', { needsText: true, prefill: 'fix the test' }), anOption('b')],
      recommendation: recommending({ option: 'a' }),
    });

    expect(rulesOf(anOpening({ questions: [question] }))).toEqual(['recommendationNotFit']);
    expect(rulesOf(anOpening({ questions: [prefilled] }))).toEqual([]);
  });

  it('says where each problem is, and is not a client error', () => {
    try {
      validateDecision(
        anOpening({ title: '', questions: [aQuestion('text', { prompt: '' })] }),
        DECISION_NOW,
      );
      expect.unreachable();
    } catch (error) {
      const invalid = error as DecisionInvalidError;
      expect(invalid.name).toBe('DecisionInvalidError');
      expect(invalid.problems).toEqual([
        { rule: 'titleBlank', at: 'decision' },
        { rule: 'promptBlank', at: 'q1' },
      ]);
      expect(invalid.message).toBe('decision refused: titleBlank@decision, promptBlank@q1');
    }
  });
});
