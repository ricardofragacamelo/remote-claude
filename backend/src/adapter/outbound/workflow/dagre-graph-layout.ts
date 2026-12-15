import { Graph, layout } from '@dagrejs/dagre';

import type {
  GraphLayout,
  LayoutBox,
  LayoutDirection,
  LayoutLink,
  LayoutPoint,
  LevelLayout,
} from '@application/workflow';

/** The room between two boxes of a rank, and between two ranks, along the way the drawing reads. */
const NODE_SEPARATION = 48;
const RANK_SEPARATION = 72;

function rounded(point: { readonly x: number; readonly y: number }): LayoutPoint {
  return { x: Math.round(point.x), y: Math.round(point.y) };
}

/** The rank direction of dagre for each of ours (plan 40, D-05). */
const RANK_DIRECTIONS: Readonly<Record<LayoutDirection, string>> = { down: 'TB', right: 'LR' };

/**
 * One level of a workflow's graph placed by `@dagrejs/dagre` (MIT — plan 36, D-02; ADR-029): top to
 * bottom, or left to right when the workflow says so (plan 40, D-05), the boxes and the links added in the order they come, so the same level gives the same
 * positions every time (S-23). Dagre places a box by its center; the answer is its top-left corner,
 * in whole pixels.
 */
export class DagreGraphLayout implements GraphLayout {
  layout(
    boxes: readonly LayoutBox[],
    links: readonly LayoutLink[],
    direction: LayoutDirection = 'down',
  ): LevelLayout {
    const graph = new Graph({ multigraph: true });
    graph.setGraph({
      rankdir: RANK_DIRECTIONS[direction],
      nodesep: NODE_SEPARATION,
      ranksep: RANK_SEPARATION,
    });
    for (const box of boxes) {
      graph.setNode(box.id, { width: box.width, height: box.height });
    }
    for (const link of links) {
      graph.setEdge({ v: link.from, w: link.to, name: link.id }, {});
    }
    layout(graph);

    const placed = new Map<string, LayoutPoint>();
    for (const box of boxes) {
      const node = graph.node(box.id);
      placed.set(box.id, rounded({ x: node.x - box.width / 2, y: node.y - box.height / 2 }));
    }
    const bends = new Map<string, readonly LayoutPoint[]>();
    for (const link of links) {
      const edge = graph.edge({ v: link.from, w: link.to, name: link.id });
      bends.set(link.id, edge.points.map(rounded));
    }
    const label = graph.graph();
    // An empty level has no size — not the -Infinity of an empty bounding box.
    return {
      boxes: placed,
      links: bends,
      width: boxes.length === 0 ? 0 : Math.round(label.width as number),
      height: boxes.length === 0 ? 0 : Math.round(label.height as number),
    };
  }
}
