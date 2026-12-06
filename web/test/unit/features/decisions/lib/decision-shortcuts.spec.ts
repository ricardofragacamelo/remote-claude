import { describe, expect, it } from 'vitest';

import { shortcutOf } from '@/features/decisions/lib/decision-shortcuts';
import { toDecision } from '@/features/decisions/services/decision.service';
import { aDecisionPayload } from '../../../../support/decisions';

const single = toDecision(aDecisionPayload('d1')).questions[0]!;

describe('the shortcuts of a card — D-18', () => {
  it('chooses by digit, counting from one, on options and on yes or no', () => {
    expect(shortcutOf('2', single, false)).toEqual({ kind: 'choose', option: 'b' });
    expect(shortcutOf('1', { ...single, kind: 'confirm', options: [] }, false)).toEqual({
      kind: 'choose',
      option: 'yes',
    });
  });

  it('answers with Enter only once complete, and ignores a digit past the options or another key', () => {
    expect(shortcutOf('Enter', single, true)).toEqual({ kind: 'answer' });
    expect(shortcutOf('Enter', single, false)).toBeNull();
    expect(shortcutOf('9', single, false)).toBeNull();
    expect(shortcutOf('0', single, false)).toBeNull();
    expect(shortcutOf('a', single, false)).toBeNull();
  });
});
