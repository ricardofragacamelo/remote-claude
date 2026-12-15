import type { GraphNode, GraphNodeKind, ProjectedGraph } from '@domain/workflow';
import type {
  GraphLayout,
  LayoutBox,
  LayoutDirection,
  LayoutLink,
  LayoutPoint,
  LevelLayout,
} from './ports/graph-layout.port';

/** A node's box, in pixels — the size every client draws it at. */
export interface NodeSize {
  readonly width: number;
  readonly height: number;
}

/** The size of a node by its kind; a group open is the size of what it holds. */
const SIZES: Readonly<Partial<Record<GraphNodeKind, NodeSize>>> = {
  trigger: { width: 180, height: 44 },
  end: { width: 56, height: 56 },
  fail: { width: 56, height: 56 },
};
const STEP_SIZE: NodeSize = { width: 220, height: 64 };

/** The room around the children of an open group, and the band of its title. */
export const GROUP_PADDING = 24;
export const GROUP_HEADER = 40;

/** The cell of the grid a degraded layout falls back to (D-07). */
const GRID_CELL = { width: 260, height: 110 } as const;

/** Where a node is drawn — absolute on the canvas — and who placed it. */
export interface PlacedBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly source: 'layout' | 'auto';
}

/** A graph placed: every node's box, every edge's bends, the size of the drawing. */
export interface Placement {
  readonly boxes: ReadonlyMap<string, PlacedBox>;
  readonly points: ReadonlyMap<string, readonly LayoutPoint[]>;
  readonly width: number;
  readonly height: number;
  /** A level fell back to the grid: the library could not place it. */
  readonly degraded: boolean;
}

/** A level placed in its own coordinates, before it is moved where its group is. */
interface Level {
  readonly local: Map<string, PlacedBox>;
  readonly links: Map<string, readonly LayoutPoint[]>;
  readonly width: number;
  readonly height: number;
}

/** The boxes of a level in a grid, in order — what a failed layout falls back to (D-07). */
export function gridLevel(boxes: readonly LayoutBox[]): LevelLayout {
  const columns = Math.max(1, Math.ceil(Math.sqrt(boxes.length)));
  const placed = new Map<string, LayoutPoint>();
  boxes.forEach((box, index) => {
    placed.set(box.id, {
      x: (index % columns) * GRID_CELL.width,
      y: Math.floor(index / columns) * GRID_CELL.height,
    });
  });
  const rows = Math.ceil(boxes.length / columns);
  return {
    boxes: placed,
    links: new Map(),
    width: Math.max(0, columns * GRID_CELL.width),
    height: Math.max(0, rows * GRID_CELL.height),
  };
}

/** The middle of a side of a box: where a link leaves it, or comes into it. */
function center(box: PlacedBox, side: 'top' | 'bottom' | 'left' | 'right'): LayoutPoint {
  if (side === 'left' || side === 'right') {
    return {
      x: Math.round(side === 'left' ? box.x : box.x + box.width),
      y: Math.round(box.y + box.height / 2),
    };
  }
  return {
    x: Math.round(box.x + box.width / 2),
    y: Math.round(side === 'top' ? box.y : box.y + box.height),
  };
}

/** A straight link from [from] to [to], leaving and entering by the sides the direction reads. */
function straightLink(
  from: PlacedBox,
  to: PlacedBox,
  direction: LayoutDirection,
): readonly LayoutPoint[] {
  return direction === 'right'
    ? [center(from, 'right'), center(to, 'left')]
    : [center(from, 'bottom'), center(to, 'top')];
}

/**
 * Places a projected graph (plan 36, B-06; D-02): one level at a time, the inside of each group first,
 * the group then a box the size of what it holds; a position the `layout` block gives stays where it
 * is (`source: layout`), relative to its group, and the rest is the library's (`source: auto`).
 */
export class GraphPlacement {
  private degraded = false;
  private readonly byGroup = new Map<string | null, GraphNode[]>();

  constructor(
    private readonly graph: ProjectedGraph,
    private readonly layout: GraphLayout | null,
    private readonly fixed: ReadonlyMap<string, LayoutPoint>,
    private readonly collapsed: boolean,
    private readonly direction: LayoutDirection = 'down',
  ) {
    for (const node of graph.nodes) {
      const list = this.byGroup.get(node.group) ?? [];
      list.push(node);
      this.byGroup.set(node.group, list);
    }
  }

  place(): Placement {
    const top = this.level(null);
    const boxes = new Map<string, PlacedBox>();
    const points = new Map<string, readonly LayoutPoint[]>();
    this.settle(null, top, { x: 0, y: 0 }, boxes, points);
    for (const edge of this.graph.edges) {
      if (!points.has(edge.id)) {
        const from = boxes.get(edge.from);
        const to = boxes.get(edge.to);
        points.set(edge.id, from && to ? straightLink(from, to, this.direction) : []);
      }
    }
    return {
      boxes,
      points,
      width: top.width,
      height: top.height,
      degraded: this.degraded,
    };
  }

  /** Moves a level where its group is, and every group inside it after it. */
  private settle(
    group: string | null,
    level: Level,
    origin: LayoutPoint,
    boxes: Map<string, PlacedBox>,
    points: Map<string, readonly LayoutPoint[]>,
  ): void {
    for (const [id, box] of level.local) {
      boxes.set(id, { ...box, x: box.x + origin.x, y: box.y + origin.y });
    }
    for (const [id, bends] of level.links) {
      points.set(
        id,
        bends.map((point) => ({ x: point.x + origin.x, y: point.y + origin.y })),
      );
    }
    for (const node of this.byGroup.get(group) ?? []) {
      const inner = this.inner.get(node.id);
      const box = boxes.get(node.id);
      if (inner !== undefined && box !== undefined) {
        const at = this.collapsed
          ? { x: box.x, y: box.y }
          : { x: box.x + GROUP_PADDING, y: box.y + GROUP_HEADER };
        this.settle(node.id, inner, at, boxes, points);
      }
    }
  }

  private readonly inner = new Map<string, Level>();

  private sizeOf(node: GraphNode): NodeSize {
    if (node.kind === 'group') {
      const inside = this.level(node.id);
      this.inner.set(node.id, inside);
      return this.collapsed
        ? STEP_SIZE
        : {
            width: inside.width + 2 * GROUP_PADDING,
            height: inside.height + GROUP_HEADER + GROUP_PADDING,
          };
    }
    return SIZES[node.kind] ?? STEP_SIZE;
  }

  /** One level: its boxes, placed by the library or the grid, then the fixed ones put back. */
  private level(group: string | null): Level {
    const nodes = this.byGroup.get(group) ?? [];
    const sizes = new Map(nodes.map((node) => [node.id, this.sizeOf(node)] as const));
    const boxes: LayoutBox[] = nodes.map((node) => ({
      id: node.id,
      ...(sizes.get(node.id) as NodeSize),
    }));
    const inLevel = new Set(sizes.keys());
    const links: LayoutLink[] = this.graph.edges
      .filter((edge) => inLevel.has(edge.from) && inLevel.has(edge.to) && edge.from !== edge.to)
      .map((edge) => ({ id: edge.id, from: edge.from, to: edge.to }));
    const laid = this.laid(boxes, links);
    return this.normalized(laid, boxes, links);
  }

  private laid(boxes: readonly LayoutBox[], links: readonly LayoutLink[]): LevelLayout {
    if (this.layout === null) {
      return gridLevel(boxes);
    }
    try {
      return this.layout.layout(boxes, links, this.direction);
    } catch {
      this.degraded = true;
      return gridLevel(boxes);
    }
  }

  /** The fixed positions put back, the links that touch them drawn straight, the level moved to 0,0. */
  private normalized(
    laid: LevelLayout,
    boxes: readonly LayoutBox[],
    links: readonly LayoutLink[],
  ): Level {
    const local = new Map<string, PlacedBox>();
    for (const box of boxes) {
      const fixed = this.fixed.get(box.id);
      const at = fixed ?? laid.boxes.get(box.id) ?? { x: 0, y: 0 };
      local.set(box.id, {
        x: at.x,
        y: at.y,
        width: box.width,
        height: box.height,
        source: fixed === undefined ? 'auto' : 'layout',
      });
    }
    const minX = Math.min(0, ...[...local.values()].map((box) => box.x));
    const minY = Math.min(0, ...[...local.values()].map((box) => box.y));
    for (const [id, box] of local) {
      local.set(id, { ...box, x: box.x - minX, y: box.y - minY });
    }
    const bends = new Map<string, readonly LayoutPoint[]>();
    for (const link of links) {
      const straight = this.fixed.has(link.from) || this.fixed.has(link.to);
      const from = local.get(link.from) as PlacedBox;
      const to = local.get(link.to) as PlacedBox;
      bends.set(
        link.id,
        straight
          ? straightLink(from, to, this.direction)
          : (laid.links.get(link.id) ?? []).map((point) => ({
              x: point.x - minX,
              y: point.y - minY,
            })),
      );
    }
    const width = Math.max(0, ...[...local.values()].map((box) => box.x + box.width));
    const height = Math.max(0, ...[...local.values()].map((box) => box.y + box.height));
    return { local, links: bends, width, height };
  }
}
