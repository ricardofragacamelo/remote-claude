import type {
  FallbackRule,
  StepTarget,
  WorkflowStep,
} from '../value-objects/workflow-definition.value-object';

/**
 * The flow of one list of steps as a graph (plan 32, B-09): who can go to whom — by `next`, by an
 * `onError` or an `onExhausted` that goes to a step. A sub-flow of a `foreach` or a `repeat` is a
 * graph of its own.
 */
export class FlowGraph {
  private readonly edges = new Map<string, Set<string>>();

  constructor(private readonly steps: ReadonlyMap<string, WorkflowStep>) {
    for (const [name, step] of steps) {
      this.edges.set(name, new Set(targetsOf(step).filter((next) => steps.has(next))));
    }
  }

  /** The steps a run of this flow can reach from its first one. */
  reachable(): ReadonlySet<string> {
    const [entry] = this.steps.keys();
    return entry === undefined ? new Set() : this.from(entry);
  }

  /** The steps that can run before [step] in some run — the ones that reach it. */
  before(step: string): ReadonlySet<string> {
    const found = new Set<string>();
    for (const name of this.steps.keys()) {
      if (name !== step && this.from(name).has(step)) {
        found.add(name);
      }
    }
    if (this.from(step, true).has(step)) {
      found.add(step);
    }
    return found;
  }

  /**
   * The loops of the flow: every set of steps that can go round back to itself, a step that goes to
   * itself included. Tarjan's strongly connected components.
   */
  cycles(): readonly (readonly string[])[] {
    const index = new Map<string, number>();
    const low = new Map<string, number>();
    const stack: string[] = [];
    const onStack = new Set<string>();
    const found: string[][] = [];
    let counter = 0;

    const visit = (node: string): void => {
      index.set(node, counter);
      low.set(node, counter);
      counter += 1;
      stack.push(node);
      onStack.add(node);

      for (const next of this.edgesOf(node)) {
        if (!index.has(next)) {
          visit(next);
          low.set(node, Math.min(low.get(node) as number, low.get(next) as number));
        } else if (onStack.has(next)) {
          low.set(node, Math.min(low.get(node) as number, index.get(next) as number));
        }
      }

      if (low.get(node) === index.get(node)) {
        const component: string[] = [];
        let member: string;
        do {
          member = stack.pop() as string;
          onStack.delete(member);
          component.push(member);
        } while (member !== node);
        if (component.length > 1 || this.edgesOf(node).has(node)) {
          found.push(component.reverse());
        }
      }
    };

    for (const node of this.steps.keys()) {
      if (!index.has(node)) {
        visit(node);
      }
    }
    return found;
  }

  /** Every step reachable from [start] — [start] itself only when [strict] is off, or a loop returns to it. */
  private from(start: string, strict = false): ReadonlySet<string> {
    const seen = new Set<string>(strict ? [] : [start]);
    const queue = [...this.edgesOf(start)];
    while (queue.length > 0) {
      const node = queue.shift() as string;
      if (!seen.has(node)) {
        seen.add(node);
        queue.push(...this.edgesOf(node));
      }
    }
    return seen;
  }

  /** Where a step of this flow can go — every step has its set, empty when it only ends. */
  private edgesOf(step: string): ReadonlySet<string> {
    return this.edges.get(step) as ReadonlySet<string>;
  }
}

function stepOf(target: StepTarget | FallbackRule): string[] {
  return typeof target === 'object' && target.kind === 'step' ? [target.step] : [];
}

/** Every step [step] can go to. */
export function targetsOf(step: WorkflowStep): readonly string[] {
  const next =
    step.next.kind === 'target'
      ? stepOf(step.next.target)
      : step.next.branches.flatMap((branch) => stepOf(branch.target));
  return [...next, ...stepOf(step.onError), ...stepOf(step.onExhausted)];
}

/** Every step [step] names as a target — the ones that exist or not, for a validation. */
export function namedTargets(
  step: WorkflowStep,
): readonly { readonly step: string; readonly field: string }[] {
  const named: { step: string; field: string }[] = [];
  if (step.next.kind === 'target') {
    named.push(...stepOf(step.next.target).map((name) => ({ step: name, field: 'next' })));
  } else {
    named.push(
      ...step.next.branches.flatMap((branch) =>
        stepOf(branch.target).map((name) => ({ step: name, field: 'next' })),
      ),
    );
  }
  named.push(...stepOf(step.onError).map((name) => ({ step: name, field: 'onError' })));
  named.push(...stepOf(step.onExhausted).map((name) => ({ step: name, field: 'onExhausted' })));
  return named;
}
