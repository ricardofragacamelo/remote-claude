import type { IssuePath } from './workflow-issue.value-object';

/**
 * What a node of the drawn flow is (plan 36, B-05): a step drawn by the kind its action gives it in
 * the catalogue, one of the reserved nodes, or the ghost of a step a `goto` names and the text lacks.
 */
export type GraphNodeKind =
  | 'trigger'
  | 'session'
  | 'human'
  | 'notify'
  | 'wait'
  | 'check'
  | 'run'
  | 'answer'
  | 'group'
  | 'end'
  | 'fail'
  | 'missing'
  | 'step';

/** Why an edge exists (plan 36, B-05; proposal §6.2, §6.5). */
export type GraphEdgeKind = 'next' | 'branch' | 'else' | 'loopBack' | 'error' | 'exhausted';

/** Where every run starts (D-08). */
export const TRIGGER_NODE = '$trigger';
/** Where a run that reached its end goes. */
export const END_NODE = '$end';
/** Where a `next: { fail }` goes. */
export const FAIL_NODE = '$fail';
/** The ghost of a step a `goto` names and the text lacks, by the name it is given. */
export const MISSING_NODE_PREFIX = '$missing:';

/** The ids no step may take: the format refuses them as names (D-08, S-19). */
export const RESERVED_NODE_IDS: readonly string[] = [TRIGGER_NODE, END_NODE, FAIL_NODE];

/** One node, before the layout places it. */
export interface GraphNode {
  readonly id: string;
  /** The step's name; empty for a reserved node. */
  readonly name: string;
  readonly kind: GraphNodeKind;
  readonly action: string | null;
  /** The container step it is inside — `null` at the top. */
  readonly group: string | null;
  /** What its label names: the trigger's `on`, the steps of a group, the step a ghost stands for. */
  readonly params: Readonly<Record<string, string | number>>;
  /** Where the step is in the text — `null` for a reserved node or a ghost. */
  readonly path: IssuePath | null;
  readonly unreachable: boolean;
  /** The step's `notes` — its description (plan 40, D-04); `null` for a reserved node or none. */
  readonly description: string | null;
  /** The engine a session step will run on, as the text writes it — read for its capabilities, never shown. */
  readonly engine: string | null;
}

/** One edge, before the layout bends it. */
export interface GraphEdge {
  readonly id: string;
  readonly from: string;
  readonly to: string;
  readonly kind: GraphEdgeKind;
  /** Its place in the `next` list of its step; `null` for one that is not a branch. */
  readonly branch: number | null;
  /** The `when`, short, with symbols (D-19). */
  readonly condition: string | null;
  /** The `maxVisits` of the step a loop goes back to. */
  readonly maxVisits: number | null;
  /** The reason of a `fail`. */
  readonly reason: string | null;
}

/** A container step and the nodes inside it, in the order of the text. */
export interface GraphGroup {
  readonly id: string;
  readonly children: readonly string[];
}

/** A workflow as a graph (plan 36, B-05): what the layout places and every client draws. */
export interface ProjectedGraph {
  readonly nodes: readonly GraphNode[];
  readonly edges: readonly GraphEdge[];
  readonly groups: readonly GraphGroup[];
}
