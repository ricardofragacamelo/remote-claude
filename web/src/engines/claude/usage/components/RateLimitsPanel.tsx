import { RefreshCw } from 'lucide-react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import type { UsagePanelProps } from '@/features/usage';
import { IconButton } from '@/shared/components/IconButton';
import { LearnMore } from '@/shared/components/LearnMore';
import { useRateLimits } from '../../hooks/useRateLimits';
import { RateLimitWindows } from '../../components/RateLimitWindows';
import { CLAUDE_USAGE_HELP } from '../lib/usage-help';

/**
 * The limits of the account, on the usage screen (plan 16, B-21, S-80): each window with its bar of
 * utilization, its state, when it resets — relative and in the user's zone — and when it was seen,
 * never pretending to be real time. The account is this machine's, shared by whoever uses the product
 * on it; an account without plan limits says why the limits do not apply.
 */
export function RateLimitsPanel({ timeZone }: UsagePanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const limits = useRateLimits();
  const headingId = useId();

  return (
    <section
      aria-labelledby={headingId}
      className="flex flex-col gap-3 rounded-lg border border-border p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={headingId} className="text-ui font-ui-strong">
            {t('engines.claude.usage.limitsTitle')}
          </h2>
          <p className="text-ui-sm text-muted-foreground">
            {t('engines.claude.usage.limitsScope')}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <IconButton
            icon={RefreshCw}
            label={t('engines.claude.usage.refresh')}
            onClick={limits.retry}
          />
          <LearnMore
            section={CLAUDE_USAGE_HELP.limits}
            topic={t('engines.claude.usage.limitsTitle')}
          />
        </div>
      </div>
      <RateLimitWindows limits={limits} timeZone={timeZone} />
    </section>
  );
}
