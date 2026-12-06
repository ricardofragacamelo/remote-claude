import { describe, expect, it } from 'vitest';

import { recommendedAnswer, recommendedAnswers } from '@domain/decision';
import { anOption, aQuestion, recommending } from '../../../support/builders/decision.builder';

describe('the recommended answers — D-22', () => {
  it('answers each kind by its own field', () => {
    expect(
      recommendedAnswer(aQuestion('single', { recommendation: recommending({ option: 'a' }) })),
    ).toEqual({
      questionId: 'q1',
      selected: ['a'],
      text: null,
      other: null,
    });
    expect(
      recommendedAnswer(
        aQuestion('multi', { recommendation: recommending({ options: ['a', 'c'] }) }),
      ),
    ).toMatchObject({ selected: ['a', 'c'] });
    expect(
      recommendedAnswer(aQuestion('confirm', { recommendation: recommending({ option: 'no' }) })),
    ).toMatchObject({ selected: ['no'] });
    expect(
      recommendedAnswer(aQuestion('text', { recommendation: recommending({ text: 'go' }) })),
    ).toEqual({
      questionId: 'q1',
      selected: [],
      text: 'go',
      other: null,
    });
  });

  it('has none without a recommendation, or one with nothing to send', () => {
    expect(recommendedAnswer(aQuestion('single'))).toBeNull();
    expect(recommendedAnswer(aQuestion('single', { recommendation: recommending({}) }))).toBeNull();
    expect(recommendedAnswer(aQuestion('multi', { recommendation: recommending({}) }))).toBeNull();
    expect(recommendedAnswer(aQuestion('text', { recommendation: recommending({}) }))).toBeNull();
  });

  it('sends the text of an option that needs one: the recommendation, else the prefill', () => {
    const options = [anOption('fix', { needsText: true, prefill: 'retry' }), anOption('skip')];

    expect(
      recommendedAnswer(
        aQuestion('single', { options, recommendation: recommending({ option: 'fix' }) }),
      ),
    ).toMatchObject({ text: 'retry' });
    expect(
      recommendedAnswer(
        aQuestion('single', {
          options,
          recommendation: recommending({ option: 'fix', text: 'mine' }),
        }),
      ),
    ).toMatchObject({ text: 'mine' });
    expect(
      recommendedAnswer(
        aQuestion('single', {
          options: [anOption('fix', { needsText: true, prefill: ' ' }), anOption('skip')],
          recommendation: recommending({ option: 'fix', text: ' ' }),
        }),
      ),
    ).toBeNull();
    expect(
      recommendedAnswer(
        aQuestion('single', {
          options: [anOption('fix', { needsText: true }), anOption('skip')],
          recommendation: recommending({ option: 'fix' }),
        }),
      ),
    ).toBeNull();
  });

  it('answers a decision only when every question is recommended', () => {
    const yes = aQuestion('confirm', { id: 'q1', recommendation: recommending({ option: 'yes' }) });

    expect(recommendedAnswers([yes, { ...yes, id: 'q2' }])).toHaveLength(2);
    expect(recommendedAnswers([yes, aQuestion('confirm', { id: 'q2' })])).toBeNull();
    expect(recommendedAnswers([])).toBeNull();
  });
});
