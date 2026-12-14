import type {
  WorkflowGraph,
  WorkflowGraphEdge,
  WorkflowGraphNode,
  WorkflowRunFlowPayload,
} from '@remote-claude/contracts';

/**
 * Graphs as the backend projects and places them (plan 36), for the specs of the drawing and of the
 * editor: a node of a kind at a place, an edge of a kind, and the flow of §6.1 of the proposal.
 */
export function aNode(
  id: string,
  kind: WorkflowGraphNode['kind'],
  at: { x: number; y: number } = { x: 0, y: 0 },
  overrides: Partial<WorkflowGraphNode> = {},
): WorkflowGraphNode {
  const reserved = id.startsWith('$');
  return {
    id,
    name: reserved ? '' : id,
    kind,
    action: reserved ? null : `${kind}.action`,
    group: null,
    params: {},
    capabilities: [],
    position: { x: at.x, y: at.y, width: 220, height: 64, source: 'auto' },
    errors: [],
    lines: reserved ? null : { start: 5, end: 9 },
    unreachable: false,
    ...overrides,
  };
}

export function anEdge(
  from: string,
  to: string,
  kind: WorkflowGraphEdge['kind'] = 'next',
  overrides: Partial<WorkflowGraphEdge> = {},
): WorkflowGraphEdge {
  return {
    id: `${from}>${to}:${kind}`,
    from,
    to,
    kind,
    branch: null,
    condition: null,
    maxVisits: null,
    reason: null,
    points: [],
    ...overrides,
  };
}

export function aGraph(
  nodes: readonly WorkflowGraphNode[],
  edges: readonly WorkflowGraphEdge[],
  overrides: Partial<WorkflowGraph> = {},
): WorkflowGraph {
  return {
    nodes: [...nodes],
    edges: [...edges],
    groups: [],
    width: 800,
    height: 600,
    layoutDegraded: false,
    collapsed: false,
    ...overrides,
  };
}

/** The example of §6.1: trigger → review → (notify-ok | send-back) → end, with a loop and a group. */
export function reviewGraph(): WorkflowGraph {
  return aGraph(
    [
      aNode('$trigger', 'trigger', { x: 200, y: 0 }, { params: { on: 'manual' } }),
      aNode(
        'review',
        'session',
        { x: 200, y: 120 },
        {
          action: 'session.start',
          capabilities: ['structuredOutput'],
        },
      ),
      aNode('notify-ok', 'notify', { x: 0, y: 260 }),
      aNode(
        'send-back',
        'notify',
        { x: 400, y: 260 },
        {
          errors: [
            {
              path: 'steps.send-back.message',
              line: 12,
              column: 5,
              messageKey: 'workflow.error.missingField',
              params: { field: 'message' },
            },
          ],
        },
      ),
      aNode(
        'each',
        'group',
        { x: 0, y: 400 },
        {
          params: { count: 1 },
          position: { x: 0, y: 400, width: 300, height: 160, source: 'auto' },
        },
      ),
      aNode('inner', 'wait', { x: 24, y: 440 }, { group: 'each' }),
      aNode(
        '$missing:gone',
        'missing',
        { x: 400, y: 400 },
        { name: 'gone', params: { step: 'gone' } },
      ),
      aNode(
        '$end',
        'end',
        { x: 200, y: 600 },
        {
          position: { x: 200, y: 600, width: 56, height: 56, source: 'auto' },
        },
      ),
    ],
    [
      anEdge('$trigger', 'review'),
      anEdge('review', 'notify-ok', 'branch', {
        branch: 0,
        condition: 'steps.review.output.verdict = approved',
      }),
      anEdge('review', 'send-back', 'else', { branch: 1 }),
      anEdge('send-back', 'review', 'loopBack', { maxVisits: 3 }),
      anEdge('notify-ok', 'each'),
      anEdge('each', '$end'),
      anEdge('send-back', '$missing:gone', 'error'),
      anEdge('notify-ok', '$end', 'exhausted'),
    ],
    { groups: [{ id: 'each', children: ['inner'], collapsed: false }] },
  );
}

/**
 * The drawing of a run as `GET /workflow-runs/:id/graph` answers it (plan 36, B-22): `review` done,
 * then `tell` running, the trigger and the end around them — overrides change any of it.
 */
export function aRunFlow(overrides: Partial<WorkflowRunFlowPayload> = {}): WorkflowRunFlowPayload {
  return {
    runId: 'run-1',
    workflowId: 'wf-review',
    version: 2,
    versions: [2],
    imported: false,
    graph: aGraph(
      [
        aNode('$trigger', 'trigger'),
        aNode('review', 'session', { x: 0, y: 100 }, { action: 'session.start' }),
        aNode('tell', 'notify', { x: 0, y: 200 }, { action: 'notify' }),
        aNode('$end', 'end', { x: 0, y: 300 }),
      ],
      [anEdge('$trigger', 'review'), anEdge('review', 'tell'), anEdge('tell', '$end')],
    ),
    states: [
      { node: '$trigger', state: 'notRun', visits: 0, current: false, seqs: [] },
      { node: 'review', state: 'done', visits: 1, current: false, seqs: [1] },
      { node: 'tell', state: 'running', visits: 1, current: true, seqs: [2] },
      { node: '$end', state: 'notRun', visits: 0, current: false, seqs: [] },
    ],
    edges: [
      { edge: '$trigger>review:next', count: 1 },
      { edge: 'review>tell:next', count: 1 },
    ],
    items: [],
    item: null,
    current: 'tell',
    errors: [],
    ...overrides,
  };
}
