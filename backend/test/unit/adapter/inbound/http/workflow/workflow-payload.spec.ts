import { describe, expect, it } from 'vitest';

import { toDryRunPayload } from '@adapter/inbound/http/workflow/workflow.payload';
import type { DryRunResult } from '@domain/workflow';

describe('a dry-run as the contract says it — plan 36, B-20', () => {
  it('carries the path with the errors of each step, where it stopped, and the batches', () => {
    const result: DryRunResult = {
      status: 'pending',
      path: [
        {
          index: 0,
          step: 'tell',
          action: 'notify',
          loop: 'each',
          item: 1,
          label: 'routes',
          visit: 1,
          prompt: null,
          next: 'review',
          decidedBy: 'flow',
          errors: [{ messageKey: 'workflow.dryRun.pathMissing', params: { path: 'inputs.x' } }],
          simulated: false,
          remediation: null,
        },
      ],
      pending: {
        kind: 'branch',
        key: 'review/-/1',
        step: 'review',
        options: [{ branch: 0, to: 'done', condition: null, remediation: null }],
        missing: ['steps.review.output.ok'],
      },
      end: null,
      reason: null,
      edges: ['tell>review'],
      batches: [{ loop: 'each', labels: ['models', 'routes'] }],
    };

    const payload = toDryRunPayload(result);

    expect(payload).toEqual(result);
    expect(payload.path[0]?.errors[0]?.params).not.toBe(result.path[0]?.errors[0]?.params);
    expect(
      toDryRunPayload({ ...result, status: 'finished', pending: null, end: 'end' }).pending,
    ).toBeNull();
  });
});
