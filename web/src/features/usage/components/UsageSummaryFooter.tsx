import { useTranslation } from 'react-i18next';

import { LearnMore } from '@/shared/components/LearnMore';
import { USAGE_HELP } from '../lib/usage-help';
import type { UsageSummary } from '../types/usage';

/**
 * The foot of the summary (plan 16, B-15, D-08): what is counted — only the sessions opened through
 * this installation —, how many turns of unknown cost are left out of the sums, and the zone the days
 * are cut in, with the way to change it.
 */
export function UsageSummaryFooter({
  summary,
  timeZone,
  onChangeZone,
}: {
  readonly summary: UsageSummary | undefined;
  readonly timeZone: string;
  onChangeZone(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const unknown = summary?.totals.unknownCostTurns ?? 0;

  return (
    <div className="flex flex-col gap-1 text-ui-xs text-muted-foreground">
      <p className="flex flex-wrap items-center gap-x-2">
        {t('usage.summary.scope')}
        <LearnMore section={USAGE_HELP.included} topic={t('usage.topic.included')} />
      </p>
      {unknown > 0 && <p>{t('usage.summary.unknownCost', { turns: unknown })}</p>}
      <p className="flex flex-wrap items-center gap-x-2">
        {t('usage.summary.timeZone', { timeZone: summary?.timeZone ?? timeZone })}
        <button
          type="button"
          className="inline-flex min-h-touch items-center underline underline-offset-4 md:min-h-0"
          onClick={onChangeZone}
        >
          {t('usage.summary.changeZone')}
        </button>
      </p>
    </div>
  );
}
