import type { LogEntry, LogTrace } from '../types/logs';

/**
 * The layers a chain crosses, outside in (plan 18, B-20): the edge it came in by (HTTP or the
 * socket), the use cases, the database, and the engine — the lines `engine.*` (D-17).
 */
export const TRACE_LAYERS = ['edge', 'application', 'database', 'engine'] as const;

export type TraceLayer = (typeof TRACE_LAYERS)[number];

/** The layer of an operation, by the first segment of its `op`. */
export function layerOf(op: string | undefined): TraceLayer {
  const head = (op ?? '').split('.')[0];

  switch (head) {
    case 'http':
    case 'ws':
      return 'edge';
    case 'db':
      return 'database';
    case 'engine':
      return 'engine';
    default:
      return 'application';
  }
}

/** One edge of I/O of the chain, placed on the time line of the whole chain. */
export interface TraceBar {
  readonly op: string;
  readonly layer: TraceLayer;
  readonly startCursor: string;
  readonly durationMs: number | null;
  readonly pending: boolean;

  /** Where it starts, in percent of the chain's span. */
  readonly offset: number;

  /** How long it is, in percent of the chain's span — at least 1, so a fast one is still seen. */
  readonly width: number;
}

/** The chain of one `traceId`, read for the drawer. */
export interface TraceChain {
  /** The lines, grouped by layer, in order inside each. */
  readonly layers: readonly { layer: TraceLayer; entries: readonly LogEntry[] }[];
  readonly bars: readonly TraceBar[];

  /** The lines at `error` or `fatal` — highlighted. */
  readonly errors: number;

  /** The operations with an entry and no exit — the one hanging is what the chain exists to show. */
  readonly pending: number;

  /** From the first line to the last, in milliseconds. */
  readonly spanMs: number;
}

/** The highest levels — the lines the drawer highlights. */
export function isFailure(entry: LogEntry): boolean {
  return entry.level === 'error' || entry.level === 'fatal';
}

function timeOf(entry: LogEntry | undefined): number {
  const at = entry === undefined ? Number.NaN : Date.parse(entry.time);
  return Number.isNaN(at) ? 0 : at;
}

/**
 * The chain of a trace as the drawer draws it: the lines by layer, and each pair of I/O as a bar
 * proportional to its duration on the span of the whole chain — a pending one runs to the end of
 * what the buffer holds, because that is as far as anybody knows it ran.
 */
export function traceChain(trace: LogTrace): TraceChain {
  const first = timeOf(trace.entries[0]);
  const last = timeOf(trace.entries.at(-1));
  const spanMs = Math.max(1, last - first);
  const byCursor = new Map(trace.entries.map((entry) => [entry.cursor, entry]));

  const bars = trace.pairs.map((pair): TraceBar => {
    const start = timeOf(byCursor.get(pair.startCursor)) - first;
    const duration = pair.durationMs ?? (pair.pending ? last - first - start : 0);

    return {
      op: pair.op,
      layer: layerOf(pair.op),
      startCursor: pair.startCursor,
      durationMs: pair.durationMs ?? null,
      pending: pair.pending,
      offset: Math.min(100, (Math.max(0, start) / spanMs) * 100),
      width: Math.max(1, Math.min(100, (duration / spanMs) * 100)),
    };
  });

  return {
    layers: TRACE_LAYERS.flatMap((layer) => {
      const entries = trace.entries.filter((entry) => layerOf(entry.op) === layer);
      return entries.length === 0 ? [] : [{ layer, entries }];
    }),
    bars,
    errors: trace.entries.filter(isFailure).length,
    pending: trace.pairs.filter((pair) => pair.pending).length,
    spanMs: last - first,
  };
}
