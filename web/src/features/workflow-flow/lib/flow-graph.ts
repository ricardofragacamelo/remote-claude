import type {
  WorkflowGraph,
  WorkflowGraphNode,
  WorkflowRunNodeState,
} from '@remote-claude/contracts';

import { logger } from '@/shared/logging/logger';

/** The state of a node in a run — the six of the proposal (§16.4; plan 36, D-15). */
export type NodeState = WorkflowRunNodeState['state'];

/** The state of one node in a run, as the canvas and the list draw it. */
export interface DrawnState {
  readonly state: NodeState;
  readonly visits: number;
}

/**
 * The graph as the screens may draw it (plan 36, D-21): an edge whose ends are not both nodes of the
 * same graph is dropped — and logged —, never drawn into the void. The generated guard checks the
 * shape; the references are checked here.
 */
export function wholeGraph(graph: WorkflowGraph): WorkflowGraph {
  const ids = new Set(graph.nodes.map((node) => node.id));
  const edges = graph.edges.filter((edge) => ids.has(edge.from) && ids.has(edge.to));
  if (edges.length !== graph.edges.length) {
    logger.warn(
      { op: 'workflowFlow.graph', dropped: graph.edges.length - edges.length },
      'edges to no node dropped',
    );
  }
  return edges.length === graph.edges.length ? graph : { ...graph, edges };
}

/** The nodes of a graph a group holds, by the group — every node at the top under `null`. */
export function childrenOf(graph: WorkflowGraph): ReadonlyMap<string | null, WorkflowGraphNode[]> {
  const byGroup = new Map<string | null, WorkflowGraphNode[]>();
  for (const node of graph.nodes) {
    byGroup.set(node.group, [...(byGroup.get(node.group) ?? []), node]);
  }
  return byGroup;
}

/** The nodes hidden by a closed group — every node inside it, however deep. */
export function hiddenBy(graph: WorkflowGraph, closed: ReadonlySet<string>): ReadonlySet<string> {
  const byGroup = childrenOf(graph);
  const hidden = new Set<string>();
  const hide = (group: string): void => {
    for (const child of byGroup.get(group) ?? []) {
      hidden.add(child.id);
      hide(child.id);
    }
  };
  for (const group of closed) {
    hide(group);
  }
  return hidden;
}

/**
 * The groups drawn closed: the ones the person closed, and — when the graph passes the ceiling (D-07)
 * — every one the person did not open.
 */
export function closedGroups(
  graph: WorkflowGraph,
  closedByPerson: ReadonlySet<string>,
  openedByPerson: ReadonlySet<string>,
): ReadonlySet<string> {
  const closed = new Set<string>();
  for (const group of graph.groups) {
    const byDefault = graph.collapsed || group.collapsed;
    if (closedByPerson.has(group.id) || (byDefault && !openedByPerson.has(group.id))) {
      closed.add(group.id);
    }
  }
  return closed;
}

/** The node an arrow key moves to from [from]: the nearest neighbour in that direction. */
export function nodeTowards(
  graph: WorkflowGraph,
  from: string,
  direction: 'up' | 'down' | 'left' | 'right',
): string | null {
  const nodes = new Map(graph.nodes.map((node) => [node.id, node]));
  const origin = nodes.get(from);
  if (origin === undefined) {
    return graph.nodes[0]?.id ?? null;
  }
  const centre = (node: WorkflowGraphNode) => ({
    x: node.position.x + node.position.width / 2,
    y: node.position.y + node.position.height / 2,
  });
  const here = centre(origin);
  const candidates = graph.nodes
    .filter((node) => node.id !== from)
    .map((node) => ({ node, at: centre(node) }))
    .map(({ node, at }) => ({ node, dx: at.x - here.x, dy: at.y - here.y }))
    .filter(({ dx, dy }) => {
      const along = { up: -dy, down: dy, left: -dx, right: dx }[direction];
      const across = direction === 'up' || direction === 'down' ? Math.abs(dx) : Math.abs(dy);
      return along > 0 && across <= along * 2;
    })
    .sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
  return candidates[0]?.node.id ?? null;
}
