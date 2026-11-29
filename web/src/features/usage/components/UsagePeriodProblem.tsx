import { useTranslation } from 'react-i18next';

import { MAX_RANGE_DAYS } from '../lib/usage-period';
import type { RangeProblem } from '../lib/usage-period';

/**
 * What is wrong with a period, said where it is chosen and before it is sent (plan 16, B-18, S-76),
 * with what to do about it.
 */
export function PeriodProblem({ problem }: { readonly problem: RangeProblem }): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <p role="alert" className="text-ui-sm text-destructive">
      {problem === 'order'
        ? t('usage.filter.outOfOrder')
        : t('usage.error.rangeTooLong', { maxDays: MAX_RANGE_DAYS })}
    </p>
  );
}
