import { isRecord } from '@domain/shared';
import { isCount, totalTokens, UsdAmount } from '@domain/usage';
import type { CostBasis, PriceBasis, TokenCounts } from '@domain/usage';

/**
 * One model of the `modelUsage` of a `result`, read into our names: what it used and cost over the
 * whole `query()` so far — a **running total**, never one turn's own (plan 16, B-02).
 */
export interface ModelCumulative {
  readonly tokens: TokenCounts;
  /** `null` when the SDK gave no usable figure for it (absent, negative, `NaN`) — S-15. */
  readonly cost: UsdAmount | null;
  readonly priceBasis: PriceBasis;
  readonly canonicalModel: string | null;
}

/** The running totals of a `query()`, model by model, as the last `result` reported them. */
export type CumulativeUsage = ReadonlyMap<string, ModelCumulative>;

/** One model's share of one turn. */
export interface ModelDelta {
  readonly model: string;
  readonly canonicalModel: string | null;
  readonly tokens: TokenCounts;
  readonly cost: UsdAmount | null;
  readonly priceBasis: PriceBasis | null;
}

/** What one turn used and cost, and how far that cost is to be trusted. */
export interface TurnDelta {
  readonly models: readonly ModelDelta[];
  /** The turn's cost, or `null` when some part of it is unknown. */
  readonly cost: UsdAmount | null;
  readonly basis: CostBasis;
  /**
   * What the next turn of the same `query()` subtracts from. For a `zeroed` result it is the
   * previous baseline, kept (S-11): a crash that reports nothing must not make the next turn
   * charge everything again.
   */
  readonly nextBaseline: CumulativeUsage;
}

/** What else a turn's delta depends on, beyond the two running totals. */
export interface TurnContext {
  /** The `result` was an error (`is_error`). */
  readonly isError: boolean;
  /** The `usage` of the turn — the main loop only, and per turn (B-02). */
  readonly turnUsage: TokenCounts;
  /**
   * The first turn after this conversation was resumed in place from a baseline we kept: if the
   * running total grew by more than this turn's own usage, somebody spent on it elsewhere (the
   * editor) between our two sessions, and the difference is not this turn's (D-02, D-19).
   */
  readonly firstAfterResume: boolean;
}

const PRICE_BASES: ReadonlyMap<string, PriceBasis> = new Map([
  ['list', 'list'],
  ['managed', 'managed'],
  ['unknown', 'unknown'],
]);

/** A plain record, or `null` — what every reader of an engine's loose JSON starts with. */
export function recordOf(value: unknown): Readonly<Record<string, unknown>> | null {
  return isRecord(value) ? value : null;
}

/** `{ [name]: value }` when [value] is a count, nothing otherwise. */
function countOf(name: keyof TokenCounts, value: unknown): TokenCounts {
  return isCount(value) ? { [name]: value } : {};
}

/**
 * The `modelUsage` of a `result`, read defensively (S-15). A field absent from an older build
 * (`costBasis`, `thinkingTokens`) takes the documented default — `list` — or is simply absent; a
 * cost that is negative, `NaN` or infinite is unknown, never an exception. An entry that is not an
 * object is skipped.
 */
export function cumulativeUsageOf(modelUsage: unknown): CumulativeUsage {
  const usage = new Map<string, ModelCumulative>();

  for (const [model, raw] of Object.entries(recordOf(modelUsage) ?? {})) {
    const entry = recordOf(raw);

    if (entry === null) {
      continue;
    }

    const cost = entry['costUSD'];
    const basis = entry['costBasis'];
    const canonical = entry['canonicalModel'];

    usage.set(model, {
      tokens: {
        ...countOf('inputTokens', entry['inputTokens']),
        ...countOf('outputTokens', entry['outputTokens']),
        ...countOf('cacheReadTokens', entry['cacheReadInputTokens']),
        ...countOf('cacheWriteTokens', entry['cacheCreationInputTokens']),
        ...countOf('reasoningTokens', entry['thinkingTokens']),
        ...countOf('webSearches', entry['webSearchRequests']),
      },
      cost: typeof cost === 'number' ? UsdAmount.fromFloat(cost) : null,
      priceBasis: (typeof basis === 'string' ? PRICE_BASES.get(basis) : undefined) ?? 'list',
      canonicalModel: typeof canonical === 'string' && canonical !== '' ? canonical : null,
    });
  }

  return usage;
}

/** The empty running total — a fresh `query()`, before its first turn. */
export const NO_USAGE: CumulativeUsage = new Map();

/** Whether every count and cost of [usage] is zero — what a crashed `result` reports (S-11). */
function isAllZero(usage: CumulativeUsage): boolean {
  return [...usage.values()].every(
    (model) => totalTokens(model.tokens) === 0 && (model.cost === null || model.cost.isZero()),
  );
}

/** [current] − [previous], category by category, or `null` when any category went down. */
function tokensMinus(current: TokenCounts, previous: TokenCounts | undefined): TokenCounts | null {
  const delta: Record<string, number> = {};

  for (const [name, value] of Object.entries(current) as [keyof TokenCounts, number][]) {
    const before = previous?.[name] ?? 0;

    if (value < before) {
      return null;
    }

    delta[name] = value - before;
  }

  return delta;
}

/** [current] − [previous] for one model, or `null` when its running total went down. */
function modelMinus(
  model: string,
  current: ModelCumulative,
  previous: ModelCumulative | undefined,
): ModelDelta | null {
  const tokens = tokensMinus(current.tokens, previous?.tokens);
  const before = previous?.cost ?? UsdAmount.ZERO;
  const cost = current.cost === null ? null : current.cost.minus(before);

  if (tokens === null || (current.cost !== null && cost === null)) {
    return null;
  }

  return {
    model,
    canonicalModel: current.canonicalModel,
    tokens,
    cost,
    priceBasis: current.priceBasis,
  };
}

/** Whether a model's share is nothing at all — a model the turn did not touch is not listed (S-12). */
function isEmptyDelta(delta: ModelDelta): boolean {
  return (
    Object.values(delta.tokens).every((value) => value === 0) &&
    (delta.cost === null || delta.cost.isZero())
  );
}

/** The turn's cost: the sum of its models', or `null` when any of them is unknown. */
function costOf(models: readonly ModelDelta[]): UsdAmount | null {
  let sum = UsdAmount.ZERO;

  for (const model of models) {
    if (model.cost === null) {
      return null;
    }
    sum = sum.plus(model.cost);
  }

  return sum;
}

/** [current] as a whole turn — the delta of a reset, or of a model seen for the first time. */
function wholeOf(current: CumulativeUsage): ModelDelta[] {
  return [...current.entries()].map(([model, cumulative]) => ({
    model,
    canonicalModel: cumulative.canonicalModel,
    tokens: cumulative.tokens,
    cost: cumulative.cost,
    priceBasis: cumulative.priceBasis,
  }));
}

/**
 * The model a turn of unknown baseline is attributed to: the one that cost the most so far, which
 * is the session's own model and not the subagent's (D-19).
 */
function mainModelOf(current: CumulativeUsage): [string, ModelCumulative] | null {
  let main: [string, ModelCumulative] | null = null;

  for (const entry of current.entries()) {
    const nanos = entry[1].cost?.nanos ?? -1n;
    if (main === null || nanos > (main[1].cost?.nanos ?? -1n)) {
      main = entry;
    }
  }

  return main;
}

/** A turn whose baseline nobody knows: the tokens of its own `usage`, and no cost (D-02, R-07). */
function unknownBaseline(current: CumulativeUsage, context: TurnContext): TurnDelta {
  const main = mainModelOf(current);

  return {
    models:
      main === null
        ? []
        : [
            {
              model: main[0],
              canonicalModel: main[1].canonicalModel,
              tokens: context.turnUsage,
              cost: null,
              priceBasis: null,
            },
          ],
    cost: null,
    basis: 'baselineUnknown',
    nextBaseline: current,
  };
}

/**
 * Every model's share of [current] over [previous] — or `null` when the running total started
 * again: some model's total went down, or a model of [previous] is gone from [current].
 */
function exactDeltas(previous: CumulativeUsage, current: CumulativeUsage): ModelDelta[] | null {
  if ([...previous.keys()].some((model) => !current.has(model))) {
    return null;
  }

  const deltas: ModelDelta[] = [];

  for (const [model, cumulative] of current.entries()) {
    const delta = modelMinus(model, cumulative, previous.get(model));

    if (delta === null) {
      return null;
    }

    if (!isEmptyDelta(delta)) {
      deltas.push(delta);
    }
  }

  return deltas;
}

/**
 * What one turn used and cost — the difference between two running totals, model by model
 * (plan 16, D-01, D-02).
 *
 * - **exact**: every model's total grew or stayed; the delta is the difference (S-08), a model new
 *   to the total enters whole (S-13) and one the turn did not touch is left out (S-12);
 * - **reset**: some total went **down**, or a model of the last total is gone from this one — `/clear` mid-session, or a resume whose first total did
 *   not carry the earlier ones — so nothing of the current total belongs to an earlier turn, and
 *   the whole of it is this one's; never a negative turn (S-10);
 * - **zeroed**: an error `result` that reports nothing at all — a crash — costs nothing, and the
 *   baseline is kept for the turn after it (S-11);
 * - **baselineUnknown**: [previous] is `null` — a conversation continued here with no baseline of
 *   ours (a fork of one begun elsewhere) — or the first turn after an in-place resume grew more than
 *   it itself used: the tokens of the turn's own `usage`, and no cost (S-22, R-07).
 *
 * @param previous the running total the last turn left, `NO_USAGE` for a fresh `query()`, or
 *   `null` when it is not known
 */
export function turnDelta(
  previous: CumulativeUsage | null,
  current: CumulativeUsage,
  context: TurnContext,
): TurnDelta {
  if (context.isError && isAllZero(current)) {
    return {
      models: [],
      cost: UsdAmount.ZERO,
      basis: 'zeroed',
      nextBaseline: previous ?? NO_USAGE,
    };
  }

  if (previous === null) {
    return unknownBaseline(current, context);
  }

  const deltas = exactDeltas(previous, current);

  if (deltas === null) {
    const whole = wholeOf(current);
    return { models: whole, cost: costOf(whole), basis: 'reset', nextBaseline: current };
  }

  const grew = deltas.reduce((sum, delta) => sum + totalTokens(delta.tokens), 0);

  if (context.firstAfterResume && grew > totalTokens(context.turnUsage)) {
    return unknownBaseline(current, context);
  }

  return { models: deltas, cost: costOf(deltas), basis: 'exact', nextBaseline: current };
}
