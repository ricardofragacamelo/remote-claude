import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { changeOf, comparable, formatCount, formatPercent, tokenCount } from '../lib/usage-format';
import type { Change } from '../lib/usage-format';
import type { UsageCard, UsageRate, UsageSummary } from '../types/usage';
import type { UsageRead } from '../hooks/usage-read';
import { UsageMoney } from './UsageMoney';

/** The three cards, in the order the screen shows them, with the key of each title. */
const CARDS = [
  ['today', 'usage.card.today'],
  ['last7Days', 'usage.card.last7Days'],
  ['month', 'usage.card.month'],
] as const;

export interface UsageCardsProps {
  readonly summary: UsageRead<UsageSummary>;
  readonly rate: UsageRate | null;
  readonly reportsCost: boolean;
}

/**
 * **Today**, **Last 7 days**, **This month** (plan 16, B-15): the cost, the tokens, the turns, and
 * how each period compares with the one before it — "new" when there was nothing before, never an
 * infinite percent (S-69). A skeleton in the shape of the cards while they load (S-66), stacked on a
 * phone (S-86).
 */
export function UsageCards({ summary, rate, reportsCost }: UsageCardsProps): React.JSX.Element {
  const { t } = useTranslation();
  const { data, isLoading, error, retry } = summary;

  if (error !== null) {
    return <ErrorState error={error} onRetry={retry} />;
  }

  return (
    <ul aria-label={t('usage.card.label')} className="grid grid-cols-1 gap-3 md:grid-cols-3">
      {CARDS.map(([id, titleKey]) => (
        <li key={id} className="flex flex-col gap-1 rounded-lg border border-border bg-card p-4">
          <h2 className="text-ui-sm font-ui-strong text-muted-foreground">{t(titleKey)}</h2>
          {data === undefined || isLoading ? (
            <Skeleton className="h-16 w-full" aria-label={t('usage.card.loading')} />
          ) : (
            <CardBody card={data.cards[id]} rate={rate} reportsCost={reportsCost} />
          )}
        </li>
      ))}
    </ul>
  );
}

/** What a card says once it is read. */
function CardBody({
  card,
  rate,
  reportsCost,
}: {
  readonly card: UsageCard;
  readonly rate: UsageRate | null;
  readonly reportsCost: boolean;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const byCost = reportsCost && card.totals.costUsd !== null;
  const change = changeOf(comparable(card.totals, byCost), comparable(card.previous, byCost));

  return (
    <>
      <UsageMoney
        className="text-lg font-ui-strong"
        costUsd={card.totals.costUsd}
        rate={rate}
        reported={reportsCost}
      />
      <p className="text-ui-sm text-muted-foreground">
        {t('usage.card.counts', {
          tokens: formatCount(tokenCount(card.totals.tokens), i18n.language),
          turns: formatCount(card.totals.turns, i18n.language),
        })}
      </p>
      <p className="text-ui-xs text-muted-foreground">{changeText(change, i18n.language, t)}</p>
    </>
  );
}

/** How a period compares with the one before, in words. */
function changeText(change: Change, locale: string, t: TFunction): string {
  if (change.kind === 'new') {
    return t('usage.card.new');
  }

  if (change.kind === 'none') {
    return t('usage.card.noPrevious');
  }

  if (change.percent === 0) {
    return t('usage.card.same');
  }

  const percent = formatPercent(Math.abs(change.percent), locale);
  return change.percent > 0 ? t('usage.card.up', { percent }) : t('usage.card.down', { percent });
}
