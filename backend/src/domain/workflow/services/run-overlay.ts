import { END_NODE, TRIGGER_NODE } from '../value-objects/workflow-graph.value-object';

/** The graph an overlay reads: the nodes, their groups, and the edges between them. */
export interface OverlaidGraph {
  readonly nodes: readonly { readonly id: string; readonly group: string | null }[];
  readonly edges: readonly { readonly id: string; readonly from: string; readonly to: string }[];
}

/** The state of a node in a run — the six of the proposal (§16.4; plan 36, D-15). */
export type NodeState = 'done' | 'running' | 'waiting' | 'failed' | 'skipped' | 'notRun';

/** One execution of a step, as the overlay reads it from the record of a run. */
export interface TraceEntry {
  readonly seq: number;
  readonly step: string;
  /** The batch it ran in, by its index — `null` outside a loop. */
  readonly item: number | null;
  /** `pending`, `running`, `waiting`, `succeeded`, `failed`, `skipped`, `cancelled`. */
  readonly status: string;
  readonly waitingFor: string | null;
  /** The error it ended with, when it still waits for a remediation. */
  readonly openError: { readonly remediations: readonly string[] } | null;
}

/** One batch of the run. */
export interface TraceItem {
  readonly loop: string;
  readonly index: number;
  readonly label: string | null;
  readonly status: string;
}

/** The record of a run, as far as the drawing needs it. */
export interface RunTrace {
  /** The status of the run: whether it still is somewhere. */
  readonly finished: boolean;
  readonly succeeded: boolean;
  readonly position: { readonly step: string; readonly item: number | null } | null;
  readonly entries: readonly TraceEntry[];
  readonly items: readonly TraceItem[];
}

/** One node's state for the batch drawn. */
export interface NodeOverlay {
  readonly node: string;
  readonly state: NodeState;
  readonly visits: number;
  readonly current: boolean;
  readonly seqs: readonly number[];
}

/** A run drawn on its graph (plan 36, B-22). */
export interface RunOverlay {
  readonly item: number | null;
  readonly states: readonly NodeOverlay[];
  readonly edges: readonly { readonly edge: string; readonly count: number }[];
  readonly current: string | null;
  readonly errors: readonly {
    readonly seq: number;
    readonly node: string;
    readonly item: number | null;
    readonly remediations: readonly string[];
  }[];
}

/** The state an execution of a step shows. */
function stateOf(entry: TraceEntry): NodeState {
  switch (entry.status) {
    case 'succeeded':
      return 'done';
    case 'failed':
      return 'failed';
    case 'skipped':
    case 'cancelled':
      return 'skipped';
    case 'waiting':
      return entry.waitingFor === 'decision' ? 'waiting' : 'running';
    default:
      return 'running';
  }
}

/** The batch drawn: the one asked for, the one the run is in, or the last that started (S-110). */
function itemDrawn(trace: RunTrace, asked: number | null): number | null {
  if (trace.items.length === 0) {
    return null;
  }
  if (asked !== null) {
    return asked;
  }
  if (trace.position?.item !== undefined && trace.position.item !== null) {
    return trace.position.item;
  }
  const started = trace.items.filter((item) => item.status !== 'pending');
  return (started.at(-1) ?? trace.items[0])?.index ?? null;
}

/** The groups every node is in, however deep — what a skipped batch skips (S-111). */
function groupsOf(graph: OverlaidGraph): ReadonlyMap<string, readonly string[]> {
  const parent = new Map(graph.nodes.map((node) => [node.id, node.group]));
  const around = new Map<string, string[]>();
  for (const node of graph.nodes) {
    const chain: string[] = [];
    let group = node.group;
    while (group !== null && group !== undefined) {
      chain.push(group);
      group = parent.get(group) ?? null;
    }
    around.set(node.id, chain);
  }
  return around;
}

/** The edges a run went along: between two executions in a row, from the trigger, to the end. */
function walked(
  graph: OverlaidGraph,
  entries: readonly TraceEntry[],
  trace: RunTrace,
): Map<string, number> {
  const counts = new Map<string, number>();
  const take = (from: string, to: string): void => {
    const edge = graph.edges.find((each) => each.from === from && each.to === to);
    if (edge !== undefined) {
      counts.set(edge.id, (counts.get(edge.id) ?? 0) + 1);
    }
  };
  const first = entries[0];
  if (first !== undefined) {
    take(TRIGGER_NODE, first.step);
  }
  entries.forEach((entry, index) => {
    const next = entries[index + 1];
    if (next !== undefined) {
      take(entry.step, next.step);
    }
  });
  const last = entries.at(-1);
  if (last !== undefined && trace.succeeded) {
    take(last.step, END_NODE);
  }
  return counts;
}

/**
 * A run on the graph of the version that ran (plan 36, B-22; D-14): for the batch drawn — the one
 * asked, the current, or the last that started (S-110) — the state of each node from its last
 * execution, its visits and its executions; the edges walked, how many times; where the run is; and
 * the errors still open with the remediations the server offers. A node that never ran is "not run";
 * a node of a skipped batch, "skipped" (S-111). Pure: the client never derives a state.
 */
export function overlayRun(
  graph: OverlaidGraph,
  trace: RunTrace,
  asked: number | null,
): RunOverlay {
  const item = itemDrawn(trace, asked);
  const entries = [...trace.entries]
    .filter((entry) => entry.item === null || entry.item === item)
    .sort((a, b) => a.seq - b.seq);
  const skippedLoops = new Set(
    trace.items
      .filter((each) => each.index === item && each.status === 'skipped')
      .map((each) => each.loop),
  );
  const around = groupsOf(graph);
  const current = trace.finished || trace.position === null ? null : trace.position.step;
  const states = graph.nodes.map((node): NodeOverlay => {
    const own = entries.filter((entry) => entry.step === node.id);
    const last = own.at(-1);
    const skipped = (around.get(node.id) ?? []).some((group) => skippedLoops.has(group));
    return {
      node: node.id,
      state: last === undefined ? (skipped ? 'skipped' : 'notRun') : stateOf(last),
      visits: own.length,
      current: node.id === current,
      seqs: own.map((entry) => entry.seq),
    };
  });
  const counts = walked(graph, entries, trace);
  return {
    item,
    states,
    edges: [...counts.entries()].map(([edge, count]) => ({ edge, count })),
    current,
    errors: trace.entries
      .filter((entry) => entry.openError !== null)
      .map((entry) => ({
        seq: entry.seq,
        node: entry.step,
        item: entry.item,
        remediations: entry.openError?.remediations ?? [],
      })),
  };
}
