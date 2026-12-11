/**
 * What each batch of a `foreach` waits for (plan 34, B-25; proposal §10.6): the batches its
 * `dependsOn` names — by label, or by number, counted from 1 — or, **with none declared, the one
 * before it** (D-26): erring on the safe side costs time; on the other side, rework.
 */

/** Why a list of batches cannot run in an order: a name it does not have, or a cycle. */
export interface DependencyProblem {
  readonly messageKey:
    'workflow.error.itemDependencyUnknown' | 'workflow.error.itemDependencyCycle';
  readonly params: Readonly<Record<string, string | number>>;
}

type Raw = Readonly<Record<string, unknown>>;

function isRecord(value: unknown): value is Raw {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The label a batch answers to in a `dependsOn`, when it has one. */
function labelOf(value: unknown): string | null {
  if (typeof value === 'string') {
    return value;
  }
  const named = isRecord(value) ? (value['label'] ?? value['title'] ?? value['name']) : null;
  return typeof named === 'string' ? named : null;
}

/** The batch [reference] names among [values], or `null`. */
function indexOf(values: readonly unknown[], reference: unknown): number | null {
  if (typeof reference === 'number' && Number.isInteger(reference)) {
    return reference >= 1 && reference <= values.length ? reference - 1 : null;
  }
  const found = values.findIndex((value) => labelOf(value) === reference);
  return found < 0 ? null : found;
}

/**
 * For each batch, the batches it waits for — or the problem of the list: a reference to a batch it
 * does not have, or a cycle (S-156).
 */
export function dependenciesOf(
  values: readonly unknown[],
): readonly (readonly number[])[] | DependencyProblem {
  const graph: number[][] = [];
  for (const [index, value] of values.entries()) {
    const declared = isRecord(value) ? value['dependsOn'] : undefined;
    if (!Array.isArray(declared)) {
      graph.push(index === 0 ? [] : [index - 1]);
      continue;
    }
    const resolved: number[] = [];
    for (const reference of declared) {
      const found = indexOf(values, reference);
      if (found === null) {
        return {
          messageKey: 'workflow.error.itemDependencyUnknown',
          params: { item: index + 1, dependsOn: String(reference) },
        };
      }
      resolved.push(found);
    }
    graph.push(resolved);
  }
  const cycle = cycleOf(graph);
  return cycle === null
    ? graph
    : { messageKey: 'workflow.error.itemDependencyCycle', params: { item: cycle + 1 } };
}

/** The first batch found on a cycle, or `null`. */
function cycleOf(graph: readonly (readonly number[])[]): number | null {
  const state = new Array<'new' | 'open' | 'done'>(graph.length).fill('new');
  const visit = (node: number): number | null => {
    if (state[node] === 'open') {
      return node;
    }
    if (state[node] === 'done') {
      return null;
    }
    state[node] = 'open';
    for (const next of graph[node] ?? []) {
      const found = visit(next);
      if (found !== null) {
        return found;
      }
    }
    state[node] = 'done';
    return null;
  };
  for (const node of graph.keys()) {
    const found = visit(node);
    if (found !== null) {
      return found;
    }
  }
  return null;
}

/**
 * The batches that **declared** they wait, directly or not, for [index] — what skipping it skips
 * too (S-84). The batch after it by default is not one: the default orders the waiting, and the work
 * goes on past a batch a person skipped.
 */
export function dependentsOf(values: readonly unknown[], index: number): number[] {
  const declared = values.map((value) => {
    const said = isRecord(value) ? value['dependsOn'] : undefined;
    return Array.isArray(said) ? said.map((reference) => indexOf(values, reference)) : [];
  });
  const found = new Set<number>();
  let grew = true;
  while (grew) {
    grew = false;
    for (const [node, needs] of declared.entries()) {
      if (
        !found.has(node) &&
        needs.some((need) => need === index || (need !== null && found.has(need)))
      ) {
        found.add(node);
        grew = true;
      }
    }
  }
  return [...found].sort((a, b) => a - b);
}

/** Whether the batches [index] waits for are all done (D-26). */
export function isReady(
  graph: readonly (readonly number[])[],
  index: number,
  done: (index: number) => boolean,
): boolean {
  return (graph[index] ?? []).every(done);
}
