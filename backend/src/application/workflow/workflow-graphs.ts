import { projectWorkflowGraph } from '@domain/workflow';
import type { GraphNode, IssuePath, ProjectedGraph, WorkflowDefinition } from '@domain/workflow';
import type { WorkflowActionCatalogue } from './action-catalog';
import { GraphPlacement } from './graph-placement';
import { directionOf, fixedPositions, notesOf } from './layout-block';
import type { GraphNote } from './layout-block';
import type { Placement, PlacedBox } from './graph-placement';
import type { GraphLayout, LayoutDirection, LayoutPoint } from './ports/graph-layout.port';
import type { WorkflowInstallation } from './ports/workflow-installation.port';
import type { LineSpan } from './ports/workflow-source-reader.port';
import { pathText } from './validate-workflow';
import type { LocatedIssue } from './validate-workflow';

/**
 * How big a graph is drawn open, and how long its layout may take (plan 36, D-07) — measured in B-06
 * on the reference machine: past {@link GraphSettings.maxOpenSteps} steps the groups are drawn
 * closed and the list of steps is the main view; past {@link GraphSettings.deadlineMs} the layout is
 * replaced by the grid.
 */
export interface GraphSettings {
  readonly maxOpenSteps: number;
  readonly deadlineMs: number;
}

/**
 * The ceiling and the deadline (D-07), measured in B-06 on the reference machine — see the plan's
 * decisions for the numbers behind them.
 */
export const DEFAULT_GRAPH_SETTINGS: GraphSettings = { maxOpenSteps: 200, deadlineMs: 2_000 };

/** What the backend reads of a graph's layout, for the log — never its content. */
export interface GraphObserver {
  laidOut(
    nodes: number,
    edges: number,
    elapsedMs: number,
    degraded: boolean,
    drawing: { readonly direction: LayoutDirection; readonly notes: number },
  ): void;
  /** The layout passed its deadline, or failed: the grid was used (S-24). */
  degraded(nodes: number, elapsedMs: number, reason: 'late' | 'failed'): void;
}

/** A clock that measures, in milliseconds. */
export type Stopwatch = () => number;

/** A node, placed, with what the screens show of it. */
export interface PlacedNode extends Omit<GraphNode, 'path' | 'engine'> {
  readonly capabilities: readonly string[];
  readonly position: PlacedBox;
  readonly errors: readonly LocatedIssue[];
  readonly lines: LineSpan | null;
}

/** The graph every client draws (plan 36, B-05, B-06). */
export interface WorkflowGraphView {
  readonly nodes: readonly PlacedNode[];
  readonly edges: readonly (ProjectedGraph['edges'][number] & {
    readonly points: readonly LayoutPoint[];
  })[];
  readonly groups: readonly {
    readonly id: string;
    readonly children: readonly string[];
    readonly collapsed: boolean;
  }[];
  readonly width: number;
  readonly height: number;
  readonly layoutDegraded: boolean;
  readonly collapsed: boolean;
  /** Drawn from the sketch of a text that does not pass the schema (plan 39, D-08). */
  readonly sketch?: boolean;
  /** Which way the drawing flows (plan 40, D-05). */
  readonly direction: LayoutDirection;
  /** The notes on the canvas (plan 40, D-06) — never nodes. */
  readonly notes: readonly GraphNote[];
}

/** What a graph is drawn from: the definition, where each step is in the text, and its errors. */
export interface GraphSource {
  readonly definition: WorkflowDefinition;
  /** The structure the text says — its `layout` block is read from here. */
  readonly raw: Readonly<Record<string, unknown>>;
  readonly span: (path: IssuePath) => LineSpan | null;
  readonly issues: readonly LocatedIssue[];
}

/** The capabilities a session node shows (12-engines): what the editor and the panel decide by. */
const SHOWN_CAPABILITIES = ['questions', 'planApproval', 'structuredOutput'] as const;

/** The step whose path is the longest prefix of an issue's path: the one it is about. */
function ownerOf(
  issue: LocatedIssue,
  paths: readonly (readonly [string, string])[],
): string | null {
  for (const [id, path] of paths) {
    if (issue.path === path || issue.path.startsWith(`${path}.`)) {
      return id;
    }
  }
  return null;
}

/**
 * The graph of a workflow, placed (plan 36, B-05, B-06; ADR-029): the domain projects, this layer
 * places — through the {@link GraphLayout} port, a level at a time — and gives each node what the
 * screens show: the capabilities of a session's engine, never its name; the lines of the step in the
 * text; the errors of the validation that are about it. Past the deadline, or when the library
 * fails, the grid, `layoutDegraded` and a warning — never an error (S-24).
 */
export class WorkflowGraphs {
  constructor(
    private readonly catalogue: WorkflowActionCatalogue,
    private readonly installation: WorkflowInstallation,
    private readonly layout: GraphLayout,
    private readonly settings: GraphSettings,
    private readonly observer: GraphObserver,
    private readonly clock: Stopwatch,
  ) {}

  of(source: GraphSource): WorkflowGraphView {
    const projected = projectWorkflowGraph(source.definition, (action) =>
      this.catalogue.kindOf(action),
    );
    const steps = projected.nodes.filter((node) => node.path !== null).length;
    const collapsed = steps > this.settings.maxOpenSteps;
    const drawing = { direction: directionOf(source.raw), notes: notesOf(source.raw) };
    const placement = this.placed(projected, fixedPositions(source.raw), collapsed, drawing);
    return { ...this.view(projected, placement, source, collapsed), ...drawing };
  }

  private placed(
    projected: ProjectedGraph,
    fixed: ReadonlyMap<string, LayoutPoint>,
    collapsed: boolean,
    drawing: { readonly direction: LayoutDirection; readonly notes: readonly GraphNote[] },
  ): Placement {
    const { direction } = drawing;
    const started = this.clock();
    const placement = new GraphPlacement(
      projected,
      this.layout,
      fixed,
      collapsed,
      direction,
    ).place();
    const elapsed = this.clock() - started;
    const size = projected.nodes.length;
    if (placement.degraded) {
      this.observer.degraded(size, elapsed, 'failed');
    }
    if (elapsed > this.settings.deadlineMs) {
      this.observer.degraded(size, elapsed, 'late');
      return {
        ...new GraphPlacement(projected, null, fixed, collapsed, direction).place(),
        degraded: true,
      };
    }
    this.observer.laidOut(size, projected.edges.length, elapsed, placement.degraded, {
      direction,
      notes: drawing.notes.length,
    });
    return placement;
  }

  private view(
    projected: ProjectedGraph,
    placement: Placement,
    source: GraphSource,
    collapsed: boolean,
  ): Omit<WorkflowGraphView, 'direction' | 'notes'> {
    const paths = projected.nodes
      .filter((node) => node.path !== null)
      .map((node) => [node.id, pathText(node.path as IssuePath)] as const)
      .sort((a, b) => b[1].length - a[1].length);
    const errors = new Map<string, LocatedIssue[]>();
    for (const issue of source.issues) {
      const owner = ownerOf(issue, paths);
      if (owner !== null) {
        errors.set(owner, [...(errors.get(owner) ?? []), issue]);
      }
    }
    return {
      nodes: projected.nodes.map(({ path, engine, ...node }) => ({
        ...node,
        capabilities: node.kind === 'session' ? this.capabilities(engine) : [],
        position: placement.boxes.get(node.id) as PlacedBox,
        errors: errors.get(node.id) ?? [],
        lines: path === null ? null : source.span(path),
      })),
      edges: projected.edges.map((edge) => ({
        ...edge,
        points: placement.points.get(edge.id) ?? [],
      })),
      groups: projected.groups.map((group) => ({ ...group, collapsed })),
      width: placement.width,
      height: placement.height,
      layoutDegraded: placement.degraded,
      collapsed,
    };
  }

  /** What the engine of a session step can do — the installation's default when it names none. */
  private capabilities(engine: string | null): readonly string[] {
    const capabilities = this.installation
      .engines()
      .get(engine ?? this.installation.defaultEngine());
    return capabilities === undefined
      ? []
      : SHOWN_CAPABILITIES.filter((capability) => capabilities[capability] === true);
  }
}
