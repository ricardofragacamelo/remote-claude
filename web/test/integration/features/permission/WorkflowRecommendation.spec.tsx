import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';

import { WorkflowRecommendation } from '@/features/permission/components/WorkflowNotices';
import type { HandOver } from '@/features/permission/types/permission';
import { render, translator } from '../../../support/render';

const t = translator('en');

/** [handOver] above the options of a card. */
function shown(handOver: HandOver): HTMLElement {
  render(<WorkflowRecommendation handOver={handOver} />);
  return screen.getByRole('region', { name: t('permission.workflow.recommended') });
}

/** What a workflow that handed a request back recommends (plan 35, B-21, D-24). */
describe('the recommendation of a workflow, above the options', () => {
  it('names the plan decision a reviewer would have taken', () => {
    const advice = shown({
      reason: 'lowConfidence',
      recommendation: { answers: null, decision: 'reject', why: null, confidence: 'low' },
      conflict: [],
    });

    expect(advice).toHaveTextContent(
      t('permission.workflow.choice', {
        choice: t('permission.workflow.reject'),
        confidence: t('permission.confidence.low'),
      }),
    );
  });

  it('names a choice written in words', () => {
    const advice = shown({
      reason: 'lowConfidence',
      recommendation: {
        answers: [{ questionId: 'q1', selected: [], other: 'yarn' }],
        decision: null,
        why: null,
        confidence: 'medium',
      },
      conflict: [],
    });
    expect(advice).toHaveTextContent('yarn');
  });

  it('says only why it came back, when the workflow recommends nothing', () => {
    const advice = shown({ reason: 'timeout', recommendation: null, conflict: [] });

    expect(advice).toHaveTextContent(t('permission.handedOver.timeout'));
    expect(advice).not.toHaveTextContent(t('permission.confidence.low'));
  });
});
