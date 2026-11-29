import type { UsageTotals } from '@application/usage';
import { COST_BASES, PRICE_BASES, TURN_OUTCOMES, UsdAmount } from '@domain/usage';
import type {
  CostBasis,
  PriceBasis,
  TokenCounts,
  TurnOutcome,
  UsageTurn,
  UsageTurnModel,
} from '@domain/usage';

/** The columns of {@link TOTALS_COLUMNS}, as the driver answers them: counts as text. */
export interface TotalsRow {
  readonly turns: number;
  readonly known_cost_turns: number;
  readonly tokens_input: string | null;
  readonly tokens_output: string | null;
  readonly tokens_cache_read: string | null;
  readonly tokens_cache_write: string | null;
  readonly tokens_reasoning: string | null;
  readonly web_searches: string | null;
  readonly cost: string;
}

const CATEGORY_COLUMNS = [
  ['inputTokens', 'tokens_input'],
  ['outputTokens', 'tokens_output'],
  ['cacheReadTokens', 'tokens_cache_read'],
  ['cacheWriteTokens', 'tokens_cache_write'],
  ['reasoningTokens', 'tokens_reasoning'],
  ['webSearches', 'web_searches'],
] as const;

/** A sum of a category as the driver answers it — `null` stays absent: no turn reported it. */
function countsOf(row: Readonly<Record<string, unknown>>): TokenCounts {
  const counts: Record<string, number> = {};
  for (const [name, column] of CATEGORY_COLUMNS) {
    const value = row[column];
    if (value !== null && value !== undefined) {
      counts[name] = Number(value);
    }
  }
  return counts;
}

/** A decimal of the database as an amount; zero for what does not read (it never happens). */
export function amountOf(text: string | null): UsdAmount | null {
  return text === null ? null : UsdAmount.parse(text);
}

/** One row of sums as {@link UsageTotals}. */
export function totalsOf(row: TotalsRow): UsageTotals {
  return {
    turns: Number(row.turns),
    knownCostTurns: Number(row.known_cost_turns),
    tokens: countsOf(row as unknown as Readonly<Record<string, unknown>>),
    cost: amountOf(row.cost) ?? UsdAmount.ZERO,
  };
}

/** A model of a turn as `json_build_object` wrote it. */
interface ModelJson {
  readonly model: string;
  readonly canonical_model: string | null;
  readonly tokens_input: number | null;
  readonly tokens_output: number | null;
  readonly tokens_cache_read: number | null;
  readonly tokens_cache_write: number | null;
  readonly tokens_reasoning: number | null;
  readonly web_searches: number | null;
  readonly cost_usd: string | null;
  readonly price_basis: string | null;
}

/** A turn as the detail query answers it. */
export interface TurnRow {
  readonly turn_id: string;
  readonly user_id: string;
  readonly session_id: string;
  readonly engine: string;
  readonly conversation_id: string;
  readonly workspace_path: string;
  readonly completed_at: Date | string;
  readonly duration_ms: number;
  readonly duration_api_ms: number | null;
  readonly num_turns: number | null;
  readonly outcome: string;
  readonly cost_usd: string | null;
  readonly cost_basis: string;
  readonly engine_baseline: Readonly<Record<string, unknown>> | null;
  readonly models: readonly ModelJson[];
}

/** [value] if it is one of [allowed], else [fallback] — the CHECKs make the fallback unreachable. */
function oneOf<T extends string>(value: string | null, allowed: readonly T[], fallback: T): T {
  return (allowed as readonly string[]).includes(value ?? '') ? (value as T) : fallback;
}

function modelOf(json: ModelJson): UsageTurnModel {
  return {
    model: json.model,
    canonicalModel: json.canonical_model,
    tokens: countsOf(json as unknown as Readonly<Record<string, unknown>>),
    cost: amountOf(json.cost_usd),
    priceBasis:
      json.price_basis === null
        ? null
        : oneOf<PriceBasis>(json.price_basis, PRICE_BASES, 'unknown'),
  };
}

/** One row of the detail query as a {@link UsageTurn}. */
export function turnOf(row: TurnRow): UsageTurn {
  return {
    turnId: row.turn_id,
    userId: row.user_id,
    sessionId: row.session_id,
    engine: row.engine,
    conversationId: row.conversation_id,
    workspacePath: row.workspace_path,
    completedAt: new Date(row.completed_at),
    durationMs: row.duration_ms,
    durationApiMs: row.duration_api_ms,
    numTurns: row.num_turns,
    outcome: oneOf<TurnOutcome>(row.outcome, TURN_OUTCOMES, 'failed'),
    cost: amountOf(row.cost_usd),
    costBasis: oneOf<CostBasis>(row.cost_basis, COST_BASES, 'baselineUnknown'),
    engineBaseline: row.engine_baseline,
    models: row.models.map(modelOf),
  };
}
