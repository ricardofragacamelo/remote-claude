import { Info } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { usagePanelAnchor } from '@/features/usage';
import { LearnMore } from '@/shared/components/LearnMore';
import { useRateLimits } from '../../hooks/useRateLimits';
import { CLAUDE_USAGE_HELP } from '../lib/usage-help';

/** The id of the limits panel this notice leads to — the one the extension registers. */
export const RATE_LIMITS_PANEL_ID = 'claude.rateLimits';

/**
 * The notice of a subscription account (plan 16, B-15, S-70): the cost on screen is the equivalent at
 * list price, not what is paid, and what limits use are the account's limits — with the way to them.
 * Only an account with plan limits is a subscription; any other shows nothing.
 */
export function SubscriptionNotice(): React.JSX.Element | null {
  const { t } = useTranslation();
  const { applicable } = useRateLimits();

  if (applicable !== true) {
    return null;
  }

  return (
    <div
      role="note"
      className="flex flex-wrap items-start gap-2 rounded-lg border border-border bg-muted p-3 text-ui-sm"
    >
      <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
      <p className="min-w-0 flex-1">{t('engines.claude.usage.subscriptionNotice')}</p>
      <button
        type="button"
        className="inline-flex min-h-touch items-center underline underline-offset-4 md:min-h-0"
        onClick={() => {
          const panel = document.getElementById(usagePanelAnchor(RATE_LIMITS_PANEL_ID));
          panel?.scrollIntoView?.({ block: 'start' });
          panel?.focus();
        }}
      >
        {t('engines.claude.usage.subscriptionLink')}
      </button>
      <LearnMore
        section={CLAUDE_USAGE_HELP.subscription}
        topic={t('engines.claude.usage.subscriptionTopic')}
      />
    </div>
  );
}
