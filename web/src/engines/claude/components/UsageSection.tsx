import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { LearnMore } from '@/shared/components/LearnMore';
import { useRateLimits } from '../hooks/useRateLimits';
import { RateLimitWindows } from './RateLimitWindows';

/**
 * "Uso": the account's rate-limit windows, as the CLI last reported them on the stream (plan 16,
 * D-09) — never real-time, and never per-user: the account is the machine's, shared by every
 * session. A fresh backend, or a machine where no session has run yet, shows no reading at all; an
 * account without plan limits says so (S-80).
 */
export function UsageSection(): React.JSX.Element {
  const { t } = useTranslation();
  const limits = useRateLimits();

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center gap-2">
        <LearnMore section="claude-usage" topic={t('engines.claude.usage.title')} />
        <IconButton
          icon={RefreshCw}
          label={t('engines.claude.usage.refresh')}
          onClick={limits.retry}
        />
      </div>
      <RateLimitWindows limits={limits} />
    </div>
  );
}
