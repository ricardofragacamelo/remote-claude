import { isRecord } from '@domain/shared';
import type { Condition } from './condition';
import { FlowGraph } from './flow-graph';
import {
  END_NODE,
  FAIL_NODE,
  MISSING_NODE_PREFIX,
  TRIGGER_NODE,
} from '../value-objects/workflow-graph.value-object';
import type {
  GraphEdge,
  GraphEdgeKind,
  GraphGroup,
  GraphNode,
  GraphNodeKind,
  ProjectedGraph,
} from '../value-objects/workflow-graph.value-object';
import type {
  FallbackRule,
  StepTarget,
  WorkflowDefinition,
  WorkflowStep,
} from '../value-objects/workflow-definition.value-object';

/** The longest condition an edge carries (the contract's bound); past it, cut with an ellipsis. */
export const CONDITION_SUMMARY_MAX = 500;

/** Each operator of a condition as a symbol, the same in every language (D-19). */
const OPERATOR_SYMBOLS: Readonly<Record<string, string>> = {
  equals: '=',
  notEquals: '≠',
  in: '∈',
  contains: '∋',
  startsWith: '^=',
  matches: '~',
  lessThan: '<',
  greaterThan: '>',
};

function literal(value: unknown): string {
  return typeof value === 'string' ? value : JSON.stringify(value);
}

function joined(parts: readonly string[], separator: string): string {
  return parts.length === 1 ? (parts[0] as string) : `(${parts.join(separator)})`;
}

function comparison(path: string, spec: unknown): string {
  const [operator, operand] = Object.entries(isRecord(spec) ? spec : {})[0] ?? ['equals', null];
  if (operator === 'exists') {
    return operand === false ? `∄ ${path}` : `∃ ${path}`;
  }
  if (operator === 'isEmpty') {
    return `${path} ${operand === false ? '≠' : '='} ∅`;
  }
  return `${path} ${OPERATOR_SYMBOLS[operator] ?? operator} ${literal(operand)}`;
}

function summaryOf(condition: Condition): string {
  const parts = Object.entries(condition).map(([key, spec]) => {
    if (key === 'all' || key === 'any') {
      return joined((spec as Condition[]).map(summaryOf), key === 'all' ? ' ∧ ' : ' ∨ ');
    }
    return key === 'not' ? `¬(${summaryOf(spec as Condition)})` : comparison(key, spec);
  });
  return parts.join(' ∧ ');
}

/**
 * A `when`, short, with symbols — `steps.review.output.verdict = approved` — the same in every
 * language (D-19); cut at the contract's bound.
 */
export function conditionSummary(condition: Condition): string {
  const summary = summaryOf(condition);
  return summary.length > CONDITION_SUMMARY_MAX
    ? `${summary.slice(0, CONDITION_SUMMARY_MAX - 1)}…`
    : summary;
}

/** What node an action draws — the catalogue's answer, given to the projection. */
export type NodeKindOf = (action: string) => GraphNodeKind;

/** Where a step goes, and why — one outgoing edge before its ends are resolved. */
interface Exit {
  readonly target: StepTarget;
  readonly kind: GraphEdgeKind;
  readonly branch: number | null;
  readonly condition: string | null;
}

function fallbackExit(rule: FallbackRule, kind: 'error' | 'exhausted'): Exit[] {
  return typeof rule === 'object' && rule.kind === 'step'
    ? [{ target: rule, kind, branch: null, condition: null }]
    : [];
}

/** Every way out of [step], in the order the text gives them. */
function exitsOf(step: WorkflowStep): Exit[] {
  const next: Exit[] =
    step.next.kind === 'target'
      ? [{ target: step.next.target, kind: 'next', branch: null, condition: null }]
      : step.next.branches.map((branch, index) => ({
          target: branch.target,
          kind: branch.when === null ? 'else' : 'branch',
          branch: index,
          condition: branch.when === null ? null : conditionSummary(branch.when),
        }));
  return [
    ...next,
    ...fallbackExit(step.onError, 'error'),
    ...fallbackExit(step.onExhausted, 'exhausted'),
  ];
}

/** Where every step is: its list, its place in it, and the group around it. */
interface Placed {
  readonly step: WorkflowStep;
  readonly list: ReadonlyMap<string, WorkflowStep>;
  readonly order: number;
  readonly group: string | null;
}

function placeAll(
  steps: ReadonlyMap<string, WorkflowStep>,
  group: string | null,
  into: Map<string, Placed>,
): void {
  [...steps.values()].forEach((step, order) => {
    into.set(step.name, { step, list: steps, order, group });
    if (step.children !== null) {
      placeAll(step.children, step.name, into);
    }
  });
}

/**
 * Builds the graph of one definition (plan 36, B-05): the projection is pure — the same definition
 * gives the same nodes and edges, in the same order (S-18).
 */
class Projection {
  private readonly nodes: GraphNode[] = [];
  private readonly edges: GraphEdge[] = [];
  private readonly groups: GraphGroup[] = [];
  private readonly placed = new Map<string, Placed>();
  private readonly ghosts = new Set<string>();
  private failNeeded = false;

  constructor(
    private readonly definition: WorkflowDefinition,
    private readonly kindOf: NodeKindOf,
  ) {
    placeAll(definition.steps, null, this.placed);
  }

  build(): ProjectedGraph {
    this.nodes.push(this.reserved(TRIGGER_NODE, 'trigger', { on: this.definition.trigger.on }));
    const entry = this.definition.steps.size === 0 ? END_NODE : this.definition.entry;
    this.edge(TRIGGER_NODE, entry, {
      target: { kind: 'step', step: entry },
      kind: 'next',
      branch: null,
      condition: null,
    });
    this.flow(this.definition.steps, null);
    this.nodes.push(this.reserved(END_NODE, 'end', {}));
    if (this.failNeeded) {
      this.nodes.push(this.reserved(FAIL_NODE, 'fail', {}));
    }
    return { nodes: this.nodes, edges: this.edges, groups: this.groups };
  }

  private reserved(
    id: string,
    kind: GraphNodeKind,
    params: Readonly<Record<string, string>>,
  ): GraphNode {
    return {
      id,
      name: '',
      kind,
      action: null,
      group: null,
      params,
      path: null,
      unreachable: false,
      description: null,
      engine: null,
    };
  }

  private flow(steps: ReadonlyMap<string, WorkflowStep>, group: string | null): void {
    const reachable = new FlowGraph(steps).reachable();
    for (const step of steps.values()) {
      this.nodes.push(this.stepNode(step, group, !reachable.has(step.name)));
      if (step.children !== null) {
        this.groups.push({ id: step.name, children: [...step.children.keys()] });
        this.flow(step.children, step.name);
      }
      for (const exit of exitsOf(step)) {
        this.exit(step, group, exit);
      }
    }
  }

  private stepNode(step: WorkflowStep, group: string | null, unreachable: boolean): GraphNode {
    const engine = step.fields['engine'];
    return {
      id: step.name,
      name: step.name,
      kind: step.children === null ? this.kindOf(step.action) : 'group',
      action: step.action,
      group,
      params: step.children === null ? {} : { count: step.children.size },
      path: step.path,
      unreachable,
      description: step.notes,
      engine: typeof engine === 'string' ? engine : this.definition.engine,
    };
  }

  /** One way out of [step], to the node it reaches — a ghost when no step has that name (S-16). */
  private exit(step: WorkflowStep, group: string | null, exit: Exit): void {
    const { target } = exit;
    if (target.kind === 'end') {
      // Inside a group, the end of the list is the end of a batch: the frame says it.
      if (group === null) {
        this.edge(step.name, END_NODE, exit);
      }
      return;
    }
    if (target.kind === 'fail') {
      this.failNeeded = true;
      this.edge(step.name, FAIL_NODE, exit, target.reason);
      return;
    }
    this.edge(step.name, this.stepTarget(target.step, group), this.looped(step, exit));
  }

  /** A `next` or a branch that goes back in its list — or to the step itself — is a loop (S-10). */
  private looped(step: WorkflowStep, exit: Exit): Exit {
    const from = this.placed.get(step.name);
    const to = exit.target.kind === 'step' ? this.placed.get(exit.target.step) : undefined;
    const back =
      to !== undefined &&
      from !== undefined &&
      to.list === from.list &&
      to.order <= from.order &&
      (exit.kind === 'next' || exit.kind === 'branch' || exit.kind === 'else');
    return back ? { ...exit, kind: 'loopBack' } : exit;
  }

  private stepTarget(name: string, group: string | null): string {
    if (this.placed.has(name)) {
      return name;
    }
    const ghost = `${MISSING_NODE_PREFIX}${name}`;
    if (!this.ghosts.has(ghost)) {
      this.ghosts.add(ghost);
      this.nodes.push({
        ...this.reserved(ghost, 'missing', { step: name }),
        name,
        group,
      });
    }
    return ghost;
  }

  private edge(from: string, to: string, exit: Exit, reason: string | null = null): void {
    const looped = exit.kind === 'loopBack' ? this.placed.get(to)?.step.maxVisits : undefined;
    this.edges.push({
      id: `${from}>${to}:${exit.kind}${exit.branch === null ? '' : `:${String(exit.branch)}`}`,
      from,
      to,
      kind: exit.kind,
      branch: exit.branch,
      condition: exit.condition,
      maxVisits: looped ?? null,
      reason,
    });
  }
}

/**
 * The graph of a workflow (plan 36, B-05; ADR-029): a node per step, by its name (D-08), and the
 * reserved `$trigger`, `$end` and `$fail`; edges for the `next` — omitted or written —, the branches
 * with their condition, the otherwise, the loops back, the `onError` and the `onExhausted`; a group
 * for every step that holds steps, whatever its action is called (R-06). What does not resolve is
 * marked, never dropped: a `goto` to no step reaches a ghost, a step no run reaches is drawn and
 * marked (S-16).
 */
export function projectWorkflowGraph(
  definition: WorkflowDefinition,
  kindOf: NodeKindOf,
): ProjectedGraph {
  return new Projection(definition, kindOf).build();
}
