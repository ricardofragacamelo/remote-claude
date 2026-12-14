import { afterEach, describe, expect, it, vi } from 'vitest';

import {
  childrenOf,
  closedGroups,
  hiddenBy,
  nodeTowards,
  wholeGraph,
} from '@/features/workflow-flow/lib/flow-graph';
import { loadCanvas, setCanvasLoader } from '@/features/workflow-flow/lib/canvas-loader';
import { nodeName } from '@/features/workflow-flow/lib/flow-words';
import { logger } from '@/shared/logging/logger';
import { aGraph, aNode, anEdge, reviewGraph } from '../../../support/workflow-graph';

afterEach(() => {
  setCanvasLoader();
  vi.restoreAllMocks();
});

describe('the graph the screens draw — plan 36, D-21', () => {
  it('drops an edge to a node the graph does not have, and logs it — S-03', () => {
    const warn = vi.spyOn(logger, 'warn');
    const graph = aGraph(
      [aNode('a', 'notify'), aNode('b', 'notify')],
      [anEdge('a', 'b'), anEdge('a', 'nowhere'), anEdge('void', 'b')],
    );

    expect(wholeGraph(graph).edges.map((edge) => edge.id)).toEqual(['a>b:next']);
    expect(warn).toHaveBeenCalledWith(
      { op: 'workflowFlow.graph', dropped: 2 },
      'edges to no node dropped',
    );
    const whole = reviewGraph();
    expect(wholeGraph(whole)).toBe(whole);
  });

  it('knows what a group holds, and what a closed group hides, however deep', () => {
    const graph = aGraph(
      [
        aNode('outer', 'group'),
        aNode('inner', 'group', undefined, { group: 'outer' }),
        aNode('leaf', 'notify', undefined, { group: 'inner' }),
        aNode('top', 'notify'),
      ],
      [],
    );

    expect(
      childrenOf(graph)
        .get('outer')
        ?.map((node) => node.id),
    ).toEqual(['inner']);
    expect([...hiddenBy(graph, new Set(['outer']))]).toEqual(['inner', 'leaf']);
    expect([...hiddenBy(graph, new Set())]).toEqual([]);
  });

  it('closes the groups the person closed, and every one past the ceiling the person did not open — S-41', () => {
    const graph = aGraph([aNode('a', 'group'), aNode('b', 'group')], [], {
      groups: [
        { id: 'a', children: [], collapsed: false },
        { id: 'b', children: [], collapsed: true },
      ],
    });

    expect([...closedGroups(graph, new Set(['a']), new Set())]).toEqual(['a', 'b']);
    expect([...closedGroups(graph, new Set(), new Set(['b']))]).toEqual([]);
    expect([...closedGroups({ ...graph, collapsed: true }, new Set(), new Set(['a']))]).toEqual([
      'b',
    ]);
  });

  it('moves with the arrows to the nearest node in that direction — S-38', () => {
    const graph = reviewGraph();

    expect(nodeTowards(graph, '$trigger', 'down')).toBe('review');
    expect(nodeTowards(graph, 'review', 'up')).toBe('$trigger');
    expect(nodeTowards(graph, 'notify-ok', 'right')).toBe('review');
    expect(nodeTowards(graph, 'send-back', 'left')).toBe('review');
    expect(nodeTowards(graph, '$end', 'down')).toBeNull();
    expect(nodeTowards(graph, 'nowhere', 'down')).toBe('$trigger');
    expect(nodeTowards(aGraph([], []), 'nowhere', 'down')).toBeNull();
  });

  it('names a reserved node by the word of its kind', () => {
    expect(nodeName(aNode('$end', 'end'), 'End')).toBe('End');
    expect(nodeName(aNode('review', 'session'), 'Session')).toBe('review');
  });
});

describe('the chunk of the canvas — plan 36, S-07', () => {
  it('is loaded once, however many screens ask', async () => {
    const Canvas = () => <div />;
    const loader = vi.fn(() => Promise.resolve(Canvas));
    setCanvasLoader(loader);

    const [first, second] = await Promise.all([loadCanvas(), loadCanvas()]);

    expect(first).toBe(Canvas);
    expect(second).toBe(Canvas);
    expect(await loadCanvas()).toBe(Canvas);
    expect(loader).toHaveBeenCalledTimes(1);
  });

  it('says the network failed, and trying again really tries again', async () => {
    const Canvas = () => <div />;
    const loader = vi
      .fn<() => Promise<typeof Canvas>>()
      .mockRejectedValueOnce(new Error('chunk'))
      .mockResolvedValueOnce(Canvas);
    setCanvasLoader(loader);

    await expect(loadCanvas()).rejects.toMatchObject({
      code: 'NETWORK_UNREACHABLE',
      messageKey: 'workflowFlow.canvas.loadFailed',
    });
    expect(await loadCanvas()).toBe(Canvas);
    expect(loader).toHaveBeenCalledTimes(2);
  });

  it('reaches the real chunk by its dynamic import', async () => {
    setCanvasLoader();
    const component = await loadCanvas();
    expect(typeof component).toBe('function');
  });
});
