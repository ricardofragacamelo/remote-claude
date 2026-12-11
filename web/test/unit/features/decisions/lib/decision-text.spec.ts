import { describe, expect, it } from 'vitest';

import {
  consequenceOf,
  keyedText,
  labelOf,
  promptOf,
  titleOf,
} from '@/features/decisions/lib/decision-text';
import { createI18n } from '@/shared/i18n';
import type { DecisionOption, DecisionQuestion } from '@/features/decisions/types/decision';

const { t } = createI18n('en');

const option = (extra: Partial<DecisionOption> = {}): DecisionOption => ({
  id: 'o',
  label: 'Label',
  description: null,
  consequence: null,
  needsText: false,
  prefill: null,
  labelKey: null,
  consequenceKey: null,
  ...extra,
});

describe('the words of a decision the backend wrote as keys — plan 34, D-41', () => {
  it('translates a key with its parameters, and keeps the text when there is none', () => {
    expect(
      keyedText(t, { key: 'workflow.decision.parkedTitle', params: { step: 'fix' } }, 'raw'),
    ).toBe(t('workflow.decision.parkedTitle', { step: 'fix' }));
    expect(keyedText(t, null, 'raw')).toBe('raw');
    // A key this build does not know shows the text it came with.
    expect(keyedText(t, { key: 'workflow.decision.fromTheFuture', params: {} }, 'raw')).toBe('raw');
    expect(titleOf(t, { title: 'Plain', titleKey: null })).toBe('Plain');
    expect(
      promptOf(t, {
        prompt: 'workflow.decision.escalatedPrompt',
        promptKey: { key: 'workflow.decision.escalatedPrompt', params: {} },
      } as DecisionQuestion),
    ).toBe(t('workflow.decision.escalatedPrompt'));
  });

  it('translates the label and the consequence of an option, or keeps their text', () => {
    expect(labelOf(t, option())).toBe('Label');
    expect(labelOf(t, option({ label: 'x', labelKey: 'workflow.remediation.skipItem' }))).toBe(
      t('workflow.remediation.skipItem'),
    );
    expect(consequenceOf(t, option())).toBeNull();
    expect(consequenceOf(t, option({ consequence: 'deploys' }))).toBe('deploys');
    expect(
      consequenceOf(
        t,
        option({
          consequence: 'workflow.consequence.stop',
          consequenceKey: 'workflow.consequence.stop',
        }),
      ),
    ).toBe(t('workflow.consequence.stop'));
  });
});
