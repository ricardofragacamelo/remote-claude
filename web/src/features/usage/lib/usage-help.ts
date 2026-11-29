import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';

/** The anchors of the parts of the usage help besides the three fixed ones — what a "learn more" opens. */
export const USAGE_HELP = {
  tokens: 'usage-tokens',
  cache: 'usage-cache',
  cacheHit: 'usage-cache-hit',
  estimate: 'usage-estimate',
  included: 'usage-included',
  days: 'usage-days',
  retention: 'usage-retention',
  basis: 'usage-basis',
  chart: 'usage-chart',
  export: 'usage-export',
} as const;

/** Each part: its anchor, its heading's key and its body's key — literals, for the orphan check. */
const PARTS: readonly (readonly [string, string, string])[] = [
  [USAGE_HELP.tokens, 'usage.help.tokensHeading', 'usage.help.tokensBody'],
  [USAGE_HELP.cache, 'usage.help.cacheHeading', 'usage.help.cacheBody'],
  [USAGE_HELP.cacheHit, 'usage.help.cacheHitHeading', 'usage.help.cacheHitBody'],
  [USAGE_HELP.estimate, 'usage.help.estimateHeading', 'usage.help.estimateBody'],
  [USAGE_HELP.included, 'usage.help.includedHeading', 'usage.help.includedBody'],
  [USAGE_HELP.days, 'usage.help.daysHeading', 'usage.help.daysBody'],
  [USAGE_HELP.retention, 'usage.help.retentionHeading', 'usage.help.retentionBody'],
  [USAGE_HELP.basis, 'usage.help.basisHeading', 'usage.help.basisBody'],
  [USAGE_HELP.chart, 'usage.help.chartHeading', 'usage.help.chartBody'],
  [USAGE_HELP.export, 'usage.help.exportHeading', 'usage.help.exportBody'],
];

/**
 * The help of the usage screen, written for somebody who never saw the product (plan 16, B-22,
 * S-83): what a token is; input, output and both sides of the cache — and why a cache read costs
 * less; what the cache hit says; that the cost is the agent's estimate, not an invoice; what counts
 * and what does not; which day a turn belongs to; how long it is kept; what each basis of a cost
 * means; how to read the chart; what the export carries. The engines' own parts come after, from
 * the slot they registered in.
 */
export function usageScreenHelp(t: TFunction): HelpExtra[] {
  return PARTS.map(([id, heading, body]) => ({ id, heading: t(heading), body: t(body) }));
}
