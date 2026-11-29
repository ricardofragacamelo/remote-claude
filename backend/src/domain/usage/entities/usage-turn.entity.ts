import type { CostBasis, PriceBasis, TurnOutcome } from '../value-objects/cost-basis.value-object';
import type { TokenCounts } from '../value-objects/token-counts.value-object';
import type { UsdAmount } from '../value-objects/usd-amount.value-object';

/** One model's share of a turn — in the canonical categories, with its cost when the engine says. */
export interface UsageTurnModel {
  readonly model: string;
  readonly canonicalModel: string | null;
  readonly tokens: TokenCounts;
  readonly cost: UsdAmount | null;
  readonly priceBasis: PriceBasis | null;
}

/**
 * One turn of a session opened here, as the `usage` module records it (plan 16, B-07, B-08):
 * whose, where, when it ended and how, what each model used and cost, how far that cost is to be
 * trusted — and the opaque baseline the engine's adapter continues a resumed conversation from.
 * Numbers and ids; never what the turn said.
 */
export interface UsageTurn {
  readonly turnId: string;
  readonly userId: string;
  readonly sessionId: string;
  readonly engine: string;
  readonly conversationId: string;
  readonly workspacePath: string;
  readonly completedAt: Date;
  readonly durationMs: number;
  readonly durationApiMs: number | null;
  readonly numTurns: number | null;
  readonly outcome: TurnOutcome;
  /** The turn's cost, or `null` when the engine reports none or part of it is unknown. */
  readonly cost: UsdAmount | null;
  readonly costBasis: CostBasis;
  readonly engineBaseline: Readonly<Record<string, unknown>> | null;
  readonly models: readonly UsageTurnModel[];
}
