/** The entry of each edge of I/O and the exit that closes it (docs/architecture/shared/03-logging.md). */
const EDGES: Readonly<Record<string, string>> = {
  'http.request': 'http.response',
  'ws.inbound': 'ws.outbound',
  'engine.input': 'engine.output',
};

/** What a line of a chain says about its edge. */
export interface EdgeLine {
  readonly op?: string;
  readonly durationMs?: number;
}

/** One entry of a chain, and the exit that closed it — `end` is `null` while none did. */
export interface IoPair {
  readonly op: string;
  /** The index of the entry line in the chain. */
  readonly start: number;
  /** The index of the exit line, or `null`: the operation is hanging, or still running. */
  readonly end: number | null;
  readonly durationMs?: number;
}

/**
 * The edges of I/O of one chain of a `traceId`, each entry matched to the first exit of its kind
 * after it, in order (plan 18, B-13, S-39). An entry with no exit is **pending** — the operation
 * that hangs, which the rule of the pair exists to make visible. An exit with no entry before it —
 * an event a command did not cause — closes nothing.
 */
export function pairIoEdges(chain: readonly EdgeLine[]): readonly IoPair[] {
  const pairs: { op: string; start: number; end: number | null; durationMs?: number }[] = [];
  const open = new Map<string, number[]>();

  chain.forEach((line, index) => {
    const op = line.op ?? '';
    const exit = EDGES[op];

    if (exit !== undefined) {
      open.set(exit, [...(open.get(exit) ?? []), pairs.length]);
      pairs.push({ op, start: index, end: null });
      return;
    }

    const waiting = open.get(op)?.shift();
    const pair = waiting === undefined ? undefined : pairs[waiting];

    if (pair !== undefined) {
      pair.end = index;
      if (line.durationMs !== undefined) {
        pair.durationMs = line.durationMs;
      }
    }
  });

  return pairs;
}
