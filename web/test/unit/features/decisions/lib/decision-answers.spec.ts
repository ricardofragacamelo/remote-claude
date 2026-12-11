import { describe, expect, it } from 'vitest';

import {
  EMPTY_DRAFT,
  answersOf,
  choose,
  isAnswered,
  isComplete,
  isFullyRecommended,
  itemsOf,
  needsText,
  textOf,
  typed,
  withItems,
  withOther,
} from '@/features/decisions/lib/decision-answers';
import { shortcutOf } from '@/features/decisions/lib/decision-shortcuts';
import { toDecision } from '@/features/decisions/services/decision.service';
import type { DecisionQuestion } from '@/features/decisions/types/decision';
import { aDecisionPayload, aProjectedPayload } from '../../../../support/decisions';

const option = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  label: id,
  description: null,
  consequence: null,
  needsText: false,
  prefill: null,
  labelKey: null,
  consequenceKey: null,
  ...extra,
});

function question(
  kind: DecisionQuestion['kind'],
  extra: Partial<DecisionQuestion> = {},
): DecisionQuestion {
  return {
    id: 'q1',
    prompt: 'Which?',
    kind,
    options: kind === 'single' || kind === 'multi' ? [option('a'), option('b')] : [],
    allowOther: false,
    recommendation: null,
    promptKey: null,
    items: [],
    itemsNotice: null,
    itemsMax: null,
    ...extra,
  };
}

describe('the draft of a decision card — B-14', () => {
  it('replaces a single choice, toggles a multi one, and drops "Other" on a single choice', () => {
    const single = question('single', { allowOther: true });
    const multi = question('multi');
    const withFree = withOther(EMPTY_DRAFT, single, 'mine');

    expect(choose(withFree, single, 'b')).toMatchObject({
      selected: { q1: ['b'] },
      other: { q1: null },
    });
    expect(choose(choose(EMPTY_DRAFT, multi, 'a'), multi, 'b').selected['q1']).toEqual(['a', 'b']);
    expect(choose(choose(EMPTY_DRAFT, multi, 'a'), multi, 'a').selected['q1']).toEqual([]);
    expect(withOther(choose(EMPTY_DRAFT, single, 'a'), single, 'x').selected['q1']).toEqual([]);
    expect(withOther(choose(EMPTY_DRAFT, multi, 'a'), multi, 'x').selected['q1']).toEqual(['a']);
    expect(withOther(choose(EMPTY_DRAFT, single, 'a'), single, null).selected['q1']).toEqual(['a']);
  });

  it('asks a text of a text question and of a chosen option that needs one, starting from its prefill — S-74', () => {
    const remediation = question('single', {
      options: [option('fix', { needsText: true, prefill: 'retry' }), option('skip')],
    });
    const chosen = choose(EMPTY_DRAFT, remediation, 'fix');

    expect(needsText(question('text'), EMPTY_DRAFT)).toBe(true);
    expect(needsText(remediation, EMPTY_DRAFT)).toBe(false);
    expect(textOf(remediation, chosen)).toBe('retry');
    expect(isAnswered(remediation, chosen)).toBe(true);
    expect(isAnswered(remediation, typed(chosen, 'q1', '  '))).toBe(false);
    expect(textOf(remediation, typed(chosen, 'q1', 'mine'))).toBe('mine');
    expect(isAnswered(question('text'), typed(EMPTY_DRAFT, 'q1', 'x'.repeat(20_001)))).toBe(false);
  });

  it('needs a choice or a free answer, and never answers a kind it does not know', () => {
    const open = question('single', { allowOther: true });

    expect(isAnswered(open, EMPTY_DRAFT)).toBe(false);
    expect(isAnswered(open, withOther(EMPTY_DRAFT, open, ' '))).toBe(false);
    expect(isAnswered(open, withOther(EMPTY_DRAFT, open, 'mine'))).toBe(true);
    expect(isAnswered(question(null), EMPTY_DRAFT)).toBe(false);
  });

  it('sends the answers in order: options, the text only where asked, a free answer only when written', () => {
    const decision = toDecision(aDecisionPayload('d1'));
    const draft = choose(EMPTY_DRAFT, decision.questions[0]!, 'b');

    expect(isComplete(decision, draft)).toBe(true);
    expect(isComplete(decision, EMPTY_DRAFT)).toBe(false);
    expect(answersOf(decision, withOther(draft, decision.questions[0]!, ' '))).toEqual([
      { questionId: 'q1', selected: ['b'], text: null, other: null, items: null },
    ]);
    const textual = toDecision(
      aDecisionPayload('d2', {
        questions: [{ ...aDecisionPayload('x').questions[0]!, kind: 'text', options: [] }],
      }),
    );
    expect(answersOf(textual, typed(EMPTY_DRAFT, 'q1', 'go'))).toEqual([
      { questionId: 'q1', selected: [], text: 'go', other: null, items: null },
    ]);
  });

  it('offers the batch only for an opened decision with every question recommended — D-22', () => {
    const partly = aDecisionPayload('d3');
    const second = { ...partly.questions[0]!, id: 'q2', recommendation: null };

    expect(isFullyRecommended(toDecision(aDecisionPayload('d1')))).toBe(true);
    expect(
      isFullyRecommended(toDecision({ ...partly, questions: [partly.questions[0]!, second] })),
    ).toBe(false);
    expect(isFullyRecommended(toDecision(aProjectedPayload('r1')))).toBe(false);
    expect(isFullyRecommended(toDecision(aDecisionPayload('d4', { questions: [] })))).toBe(false);
  });
});

describe('the answer of a list of batches — plan 34, D-31', () => {
  const list = (items: readonly string[], itemsMax: number | null = 3) =>
    question('list', { items, itemsMax });

  it('approves a list that can run, rejects any, and sends the list approved as edited — S-192', () => {
    const proposed = list(['a', 'b']);
    const approved = choose(EMPTY_DRAFT, proposed, 'approve');

    expect(itemsOf(proposed, EMPTY_DRAFT)).toEqual(['a', 'b']);
    expect(isAnswered(proposed, EMPTY_DRAFT)).toBe(false);
    expect(isAnswered(proposed, approved)).toBe(true);
    expect(isAnswered(proposed, withItems(approved, 'q1', ['a', ' ']))).toBe(false);
    expect(isAnswered(proposed, withItems(approved, 'q1', []))).toBe(false);
    expect(isAnswered(list(['a', 'b', 'c', 'd']), approved)).toBe(false);
    expect(isAnswered(list(Array.from({ length: 51 }, String), null), approved)).toBe(false);
    expect(isAnswered(list([]), choose(EMPTY_DRAFT, proposed, 'reject'))).toBe(true);

    const decision = { questions: [proposed] } as unknown as Parameters<typeof answersOf>[0];
    expect(answersOf(decision, withItems(approved, 'q1', [' x ', 'b']))).toEqual([
      { questionId: 'q1', selected: ['approve'], text: null, other: null, items: ['x', 'b'] },
    ]);
    expect(answersOf(decision, choose(EMPTY_DRAFT, proposed, 'reject'))).toEqual([
      { questionId: 'q1', selected: ['reject'], text: null, other: null, items: null },
    ]);
  });

  it('chooses an answer of a list with a digit — D-18', () => {
    expect(shortcutOf('1', list(['a']), false)).toEqual({ kind: 'choose', option: 'approve' });
    expect(shortcutOf('2', list(['a']), false)).toEqual({ kind: 'choose', option: 'reject' });
    expect(shortcutOf('3', list(['a']), false)).toBeNull();
  });
});
