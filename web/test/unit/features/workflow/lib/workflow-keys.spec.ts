import { describe, expect, it } from 'vitest';

import { workflowKeys } from '@/features/workflow/lib/workflow-keys';

/** Whether [key] starts with [prefix] — what an invalidation by prefix reaches. */
const under = (prefix: readonly unknown[], key: readonly unknown[]): boolean =>
  prefix.every((part, index) => key[index] === part);

describe('the keys of the workflows cache — S-185', () => {
  it('puts every key under the root, and every run key under the runs', () => {
    const filters = { status: 'running' };
    const keys = [
      workflowKeys.list(),
      workflowKeys.detail('w1'),
      workflowKeys.version('w1', 2),
      workflowKeys.runs(),
      workflowKeys.runList(filters),
      workflowKeys.run('r1'),
      workflowKeys.runText('r1'),
    ];

    expect(keys.every((key) => under(workflowKeys.all, key))).toBe(true);
    expect(
      [workflowKeys.runList(filters), workflowKeys.run('r1'), workflowKeys.runText('r1')].every(
        (key) => under(workflowKeys.runs(), key),
      ),
    ).toBe(true);
    expect(under(workflowKeys.runs(), workflowKeys.list())).toBe(false);
  });

  it('tells one workflow, one version and one run apart', () => {
    expect(workflowKeys.detail('w1')).not.toEqual(workflowKeys.detail('w2'));
    expect(workflowKeys.version('w1', 1)).not.toEqual(workflowKeys.version('w1', 2));
    expect(workflowKeys.run('r1')).not.toEqual(workflowKeys.runText('r1'));
    expect(workflowKeys.runList({})).toEqual(['workflows', 'runs', 'list', {}]);
  });
});
