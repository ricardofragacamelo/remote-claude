import type {
  BreakdownView,
  CardView,
  DetailView,
  SummaryView,
  TimeseriesView,
  UsageSettings,
  UsageTotals,
} from '@application/usage';
import { cacheHitRatio, UsdAmount } from '@domain/usage';
import type { UsageTurn } from '@domain/usage';
import type {
  UsageBreakdownPagePayload,
  UsageDetailPayload,
  UsageSettingsPayload,
  UsageSummaryPayload,
  UsageTimeseriesPayload,
  UsageCard,
  UsageTotals as UsageTotalsPayload,
  UsageTurn as UsageTurnPayload,
} from '@remote-claude/contracts';

/**
 * The views of the usage use cases as the contract carries them (plan 16, B-03): money as a
 * decimal string with six places, ratios as whole percents (D-24), instants as ISO strings.
 */

/** The totals; `costUsd` is `null` only when there were turns and none reported a cost. */
export function totalsPayload(totals: UsageTotals): UsageTotalsPayload {
  return {
    turns: totals.turns,
    tokens: totals.tokens,
    costUsd: totals.turns > 0 && totals.knownCostTurns === 0 ? null : totals.cost.toWire(),
    unknownCostTurns: totals.turns - totals.knownCostTurns,
  };
}

/** Cache read ÷ all input, as a whole percent — `null` with no input (S-45). */
export function cacheHitPercent(totals: UsageTotals): number | null {
  const ratio = cacheHitRatio(totals.tokens);
  return ratio === null ? null : Math.round(ratio * 100);
}

/** The mean cost of the turns of known cost — `null` with none (S-46). */
export function averageCost(totals: UsageTotals): string | null {
  return totals.knownCostTurns === 0
    ? null
    : (
        UsdAmount.fromNanos(totals.cost.nanos / BigInt(totals.knownCostTurns)) ?? UsdAmount.ZERO
      ).toWire();
}

function cardPayload(card: CardView): UsageCard {
  return {
    from: card.from,
    to: card.to,
    totals: totalsPayload(card.totals),
    previous: totalsPayload(card.previous),
  };
}

export function summaryPayload(view: SummaryView): UsageSummaryPayload {
  return {
    timeZone: view.timeZone,
    from: view.from,
    to: view.to,
    totals: totalsPayload(view.totals),
    cards: {
      today: cardPayload(view.cards.today),
      last7Days: cardPayload(view.cards.last7Days),
      month: cardPayload(view.cards.month),
    },
  };
}

export function timeseriesPayload(view: TimeseriesView): UsageTimeseriesPayload {
  return {
    timeZone: view.timeZone,
    granularity: view.granularity,
    models: [...view.models],
    others: view.others,
    buckets: view.buckets.map((bucket) => ({
      start: bucket.start,
      totals: totalsPayload(bucket.totals),
      models: bucket.models.map((entry) => ({
        model: entry.model,
        totals: totalsPayload(entry.totals),
      })),
    })),
  };
}

export function breakdownPayload(view: BreakdownView): UsageBreakdownPagePayload {
  return {
    dimension: view.dimension,
    rows: view.rows.map((row) => ({
      key: row.key,
      folder: row.folder,
      sessionId: row.sessionId,
      engine: row.engine,
      conversationId: row.conversationId,
      model: row.model,
      title: row.title,
      startedAt: row.startedAt?.toISOString() ?? null,
      totals: totalsPayload(row.totals),
      cacheHitPercent: cacheHitPercent(row.totals),
      averageCostUsd: averageCost(row.totals),
      lastActivityAt: row.lastActivityAt.toISOString(),
    })),
    nextCursor: view.nextCursor,
  };
}

function turnPayload(turn: UsageTurn): UsageTurnPayload {
  return {
    turnId: turn.turnId,
    sessionId: turn.sessionId,
    completedAt: turn.completedAt.toISOString(),
    durationMs: turn.durationMs,
    outcome: turn.outcome,
    costBasis: turn.costBasis,
    costUsd: turn.cost?.toWire() ?? null,
    models: turn.models.map((model) => ({
      model: model.model,
      tokens: model.tokens,
      costUsd: model.cost?.toWire() ?? null,
      priceBasis: model.priceBasis,
    })),
  };
}

export function detailPayload(view: DetailView): UsageDetailPayload {
  return {
    kind: view.kind,
    sessionId: view.sessionId,
    engine: view.engine,
    conversationId: view.conversationId,
    title: view.title,
    folders: [...view.folders],
    models: [...view.models],
    startedAt: view.startedAt.toISOString(),
    endedAt: view.endedAt.toISOString(),
    totals: totalsPayload(view.totals),
    cacheHitPercent: cacheHitPercent(view.totals),
    averageCostUsd: averageCost(view.totals),
    turns: view.turns.map(turnPayload),
    nextCursor: view.nextCursor,
  };
}

export function settingsPayload(settings: UsageSettings): UsageSettingsPayload {
  return { timeZone: settings.timeZone, rate: settings.rate };
}
