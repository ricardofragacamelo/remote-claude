import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { approximateText, moneyText } from '../lib/usage-format';
import type { UsageRate } from '../types/usage';

export interface UsageMoneyProps {
  /** Dollars as the contract writes them, `null` when no turn reported a cost. */
  readonly costUsd: string | null;
  readonly rate: UsageRate | null;

  /** Whether the agent behind this amount reports a cost at all — "not reported" when it does not. */
  readonly reported: boolean;
  readonly className?: string;
}

/**
 * A cost (plan 16, B-15): dollars in the active language — "< $0.01" below a cent, "not reported"
 * for an agent that reports none (never a zero it did not say) — and, with a manual rate, the
 * approximate amount in the other currency, smaller, beside it, labelled as an approximation with the
 * day the rate was informed (D-04).
 */
export function UsageMoney({
  costUsd,
  rate,
  reported,
  className,
}: UsageMoneyProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const shown = reported ? costUsd : null;
  const approximate = approximateText(shown, rate, i18n.language);

  return (
    <span className={cn('inline-flex flex-wrap items-baseline gap-x-2', className)}>
      <span className={cn(shown === null && 'text-ui text-muted-foreground')}>
        {moneyText(shown, i18n.language, t)}
      </span>
      {approximate !== null && rate !== null && (
        <span className="text-ui-xs text-muted-foreground">
          {t('usage.money.approximate', { amount: approximate, day: rate.informedOn })}
        </span>
      )}
    </span>
  );
}
