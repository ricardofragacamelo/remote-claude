import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';

/** The anchors of the parts this extension adds to the help of the usage screen. */
export const CLAUDE_USAGE_HELP = {
  subscription: 'claude-usage-subscription',
  limits: 'claude-usage-limits',
} as const;

/**
 * The parts of the usage help only this agent has (plan 16, B-22, S-83): a subscription account
 * against a key of the API — what the cost on screen means for each —, and the limits of the
 * account: what each window is, and why a reading is never real time.
 */
export function claudeUsageHelp(t: TFunction): readonly HelpExtra[] {
  return [
    {
      id: CLAUDE_USAGE_HELP.subscription,
      heading: t('engines.claude.usage.helpSubscriptionHeading'),
      body: t('engines.claude.usage.helpSubscriptionBody'),
    },
    {
      id: CLAUDE_USAGE_HELP.limits,
      heading: t('engines.claude.usage.helpLimitsHeading'),
      body: t('engines.claude.usage.helpLimitsBody'),
    },
  ];
}
