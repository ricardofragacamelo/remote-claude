import type { TFunction } from 'i18next';
import { ArrowLeft, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import { IconButton } from '@/shared/components/IconButton';
import { LearnMore } from '@/shared/components/LearnMore';
import { LoadMore } from '@/shared/components/LoadMore';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { Button } from '@/shared/components/ui/button';
import { useUsageDetail } from '../hooks/useUsagePages';
import { formatCount, formatInstant, formatPercent, tokenCount } from '../lib/usage-format';
import { USAGE_HELP } from '../lib/usage-help';
import type { UsageAmounts, UsageDetail, UsageRate, UsageSubject } from '../types/usage';
import { UsageMoney } from './UsageMoney';
import { UsageSparkline } from './UsageSparkline';
import { UsageTurnList } from './UsageTurnList';

export interface UsageDetailPanelProps {
  readonly subject: UsageSubject;
  onClose(): void;
  readonly timeZone: string;
  readonly rate: UsageRate | null;

  /** Whether the agent of this detail reports a cost. */
  reportsCost(engine: string | null): boolean;
}

/**
 * The detail of a session or a conversation (plan 16, B-19), beside the screen and reached by its own
 * link: where it ran, with what, when; its totals; the cost as it grew; and its turns, each with the
 * basis of its cost said in a sentence (S-78). Somebody else's, or one that does not exist, is a
 * translated error with the way back (S-87).
 */
export function UsageDetailPanel({
  subject,
  onClose,
  timeZone,
  rate,
  reportsCost,
}: UsageDetailPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const paged = useUsageDetail(subject);
  const first = paged.pages?.[0];
  const turns = paged.pages?.flatMap((page) => page.turns) ?? [];
  const amounts: UsageAmounts | null =
    first === undefined ? null : { timeZone, rate, reported: reportsCost(first.engine) };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-2">
        <h2 className="min-w-0 text-ui font-ui-strong break-words">
          {first === undefined ? t('usage.detail.title') : titleOf(first, t)}
        </h2>
        <IconButton icon={X} label={t('usage.detail.close')} onClick={onClose} />
      </div>

      {paged.error === null ? (
        <LoadStatus
          isLoading={paged.isLoading}
          loadingLabel={t('usage.detail.loading')}
          error={null}
          onRetry={paged.reload}
          rows={6}
        />
      ) : (
        <div className="flex flex-col gap-2">
          <ErrorState error={paged.error} onRetry={paged.reload} />
          <Button variant="outline" className="self-start" onClick={onClose}>
            <ArrowLeft className="size-4" aria-hidden />
            {t('usage.detail.back')}
          </Button>
        </div>
      )}

      {first !== undefined && amounts !== null && (
        <>
          <DetailFacts detail={first} amounts={amounts} />
          <UsageSparkline turns={turns} byCost={amounts.reported} />
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-ui-sm font-ui-strong">{t('usage.detail.turns')}</h3>
            <LearnMore section={USAGE_HELP.basis} topic={t('usage.topic.basis')} />
          </div>
          <UsageTurnList turns={turns} amounts={amounts} />
          <LoadMore
            hasMore={paged.hasMore}
            isLoading={paged.isLoadingMore}
            error={paged.moreError}
            onLoadMore={paged.loadMore}
            label={t('usage.detail.more')}
            loadingLabel={t('usage.detail.moreLoading')}
          />
        </>
      )}
    </div>
  );
}

/** What a detail is called: the conversation's title, or a short id when the history could not say. */
function titleOf(detail: UsageDetail, t: TFunction): string {
  return detail.title ?? t('usage.detail.untitled', { id: detail.conversationId.slice(0, 8) });
}

/** The facts of a detail, as a list of terms. */
function DetailFacts({
  detail,
  amounts,
}: {
  readonly detail: UsageDetail;
  readonly amounts: UsageAmounts;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const { timeZone, rate, reported } = amounts;
  const locale = i18n.language;
  const facts: readonly (readonly [string, React.ReactNode])[] = [
    ['usage.detail.folders', detail.folders.join('\n') || t('usage.table.none')],
    ['usage.detail.models', detail.models.join('\n') || t('usage.table.none')],
    ['usage.detail.started', formatInstant(detail.startedAt, locale, timeZone)],
    ['usage.detail.ended', formatInstant(detail.endedAt, locale, timeZone)],
    ['usage.detail.owner', t('usage.detail.ownerYou')],
    ['usage.detail.turnCount', formatCount(detail.totals.turns, locale)],
    ['usage.detail.tokens', formatCount(tokenCount(detail.totals.tokens), locale)],
    [
      'usage.detail.cost',
      <UsageMoney key="cost" costUsd={detail.totals.costUsd} rate={rate} reported={reported} />,
    ],
    [
      'usage.detail.cacheHit',
      detail.cacheHitPercent === null
        ? t('usage.table.none')
        : formatPercent(detail.cacheHitPercent, locale),
    ],
    [
      'usage.detail.averageCost',
      <UsageMoney key="average" costUsd={detail.averageCostUsd} rate={null} reported={reported} />,
    ],
  ];

  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-ui-sm">
      {facts.map(([key, value]) => (
        <div key={key} className="contents">
          <dt className="text-muted-foreground">{t(key)}</dt>
          <dd className="min-w-0 break-words whitespace-pre-line">{value}</dd>
        </div>
      ))}
    </dl>
  );
}
