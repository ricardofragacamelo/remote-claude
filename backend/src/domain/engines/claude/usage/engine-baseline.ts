import { isCount, UsdAmount } from '@domain/usage';
import type { PriceBasis, TokenCounts } from '@domain/usage';
import { recordOf } from './turn-delta';
import type { CumulativeUsage, ModelCumulative } from './turn-delta';

/** The version of the shape below — a reader meets an older one by refusing it, never by guessing. */
const BASELINE_VERSION = 1;

/** One model of a baseline as JSON: counts and the cost in nano-dollars as a decimal string. */
interface StoredModel {
  readonly tokens: TokenCounts;
  readonly costNanos: string | null;
  readonly priceBasis: PriceBasis;
  readonly canonicalModel: string | null;
}

/**
 * The running total a turn leaves, as the opaque `engine_baseline` the core keeps for the
 * conversation (plan 16, D-02): only numbers and names of models, never text. The core stores and
 * returns it without reading it; only this extension knows its shape.
 */
export function baselineToJson(usage: CumulativeUsage): Record<string, unknown> {
  const models: Record<string, StoredModel> = {};

  for (const [model, cumulative] of usage.entries()) {
    models[model] = {
      tokens: cumulative.tokens,
      costNanos: cumulative.cost === null ? null : cumulative.cost.nanos.toString(),
      priceBasis: cumulative.priceBasis,
      canonicalModel: cumulative.canonicalModel,
    };
  }

  return { v: BASELINE_VERSION, models };
}

/** The counts of a stored model — a value that is not a count is left out, as the SDK's would be. */
function tokensOf(raw: unknown): TokenCounts {
  const counts: Record<string, number> = {};

  for (const [name, value] of Object.entries(recordOf(raw) ?? {})) {
    if (isCount(value)) {
      counts[name] = value;
    }
  }

  return counts;
}

/** The stored cost: `null` when none was stored, `undefined` when what is there is no cost at all. */
function storedCostOf(raw: unknown): UsdAmount | null | undefined {
  if (raw === null) {
    return null;
  }
  return typeof raw === 'string' && /^\d+$/.test(raw)
    ? (UsdAmount.fromNanos(BigInt(raw)) ?? undefined)
    : undefined;
}

/** The stored price basis — `list` for anything this build did not write. */
function storedBasisOf(raw: unknown): PriceBasis {
  return raw === 'managed' || raw === 'unknown' ? raw : 'list';
}

/** One stored model, or `null` when it is not one. */
function modelOf(raw: unknown): ModelCumulative | null {
  const entry = recordOf(raw);
  const cost = storedCostOf(entry?.['costNanos']);

  if (entry === null || cost === undefined) {
    return null;
  }

  const canonical = entry['canonicalModel'];

  return {
    tokens: tokensOf(entry['tokens']),
    cost,
    priceBasis: storedBasisOf(entry['priceBasis']),
    canonicalModel: typeof canonical === 'string' ? canonical : null,
  };
}

/**
 * A stored baseline back as a running total — or `null` when it is not one this build wrote (no
 * baseline, another version, a model that does not read): a baseline nobody can trust is an
 * unknown baseline, and the next turn says so instead of charging a guess (D-02).
 */
export function baselineFromJson(raw: unknown): CumulativeUsage | null {
  const stored = recordOf(raw);
  const models = recordOf(stored?.['models']);

  if (stored === null || stored['v'] !== BASELINE_VERSION || models === null) {
    return null;
  }

  const usage = new Map<string, ModelCumulative>();

  for (const [model, entry] of Object.entries(models)) {
    const read = modelOf(entry);

    if (read === null) {
      return null;
    }

    usage.set(model, read);
  }

  return usage;
}
