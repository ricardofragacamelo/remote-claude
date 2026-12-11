import { describe, expect, it } from 'vitest';

import { dependenciesOf, dependentsOf, isReady } from '@domain/workflow';

describe('what each batch waits for — plan 34, B-25', () => {
  it('waits for the one before by default, and for what it names by label, title, name or number', () => {
    expect(dependenciesOf(['a', 'b', 'c'])).toEqual([[], [0], [1]]);
    expect(
      dependenciesOf([
        { title: 'a' },
        { name: 'b', dependsOn: [] },
        { label: 'c', dependsOn: ['a', 2] },
        { dependsOn: [3] },
        7,
      ]),
    ).toEqual([[], [], [0, 1], [2], [3]]);
  });

  it('refuses a batch it does not have, a number out of the list, and a cycle — S-156', () => {
    expect(dependenciesOf([{ label: 'a', dependsOn: ['z'] }])).toEqual({
      messageKey: 'workflow.error.itemDependencyUnknown',
      params: { item: 1, dependsOn: 'z' },
    });
    expect(dependenciesOf(['a', { label: 'b', dependsOn: [3] }])).toMatchObject({
      params: { dependsOn: '3' },
    });
    expect(dependenciesOf([{ label: 'a', dependsOn: [0.5] }])).toMatchObject({
      messageKey: 'workflow.error.itemDependencyUnknown',
    });
    expect(dependenciesOf([{ label: 'a', dependsOn: ['a'] }])).toEqual({
      messageKey: 'workflow.error.itemDependencyCycle',
      params: { item: 1 },
    });
  });

  it('is ready when what it waits for is', () => {
    const graph = [[], [0], [0, 1]];
    expect(isReady(graph, 2, (index) => index === 0)).toBe(false);
    expect(isReady(graph, 1, (index) => index === 0)).toBe(true);
    expect(isReady(graph, 9, () => false)).toBe(true);
  });

  it('lists the batches that declared they wait for one, directly or not — S-84', () => {
    const values = [
      { label: 'a' },
      { label: 'b' },
      { label: 'c', dependsOn: ['a'] },
      { label: 'd', dependsOn: ['c', 'nope'] },
    ];

    expect(dependentsOf(values, 0)).toEqual([2, 3]);
    // The one after by default is not a dependent: skipping it does not skip it.
    expect(dependentsOf(values, 1)).toEqual([]);
  });
});
