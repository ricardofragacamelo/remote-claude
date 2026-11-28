import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { LoadMore } from '@/shared/components/LoadMore';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { kindShortName } from '@/shared/lib/tool-label';
import { useDeviceHistory } from '../hooks/useDeviceHistory';
import { instantOf } from '../lib/device-time';
import type { DeviceFact } from '../types/device';

/** The facts the trail keeps about a device, by kind — as literals, so the orphan check sees them. */
const FACT_KEYS: Readonly<Record<string, string>> = {
  'device.registered': 'devices.fact.registered',
  'device.approved': 'devices.fact.approved',
  'device.renamed': 'devices.fact.renamed',
  'device.pushTested': 'devices.fact.pushTested',
  'device.revoked': 'devices.fact.revoked',
  'device.expired': 'devices.fact.expired',
};

const DECISION_KEYS = {
  allowed: 'devices.history.allowed',
  denied: 'devices.history.denied',
} as const;

/** What one fact is called — a kind this build does not know is named as it came, never dropped. */
function factLabel(fact: DeviceFact, t: ReturnType<typeof useTranslation>['t']): string {
  const key = FACT_KEYS[fact.kind];

  return key === undefined ? t('devices.fact.other', { kind: fact.kind }) : t(key);
}

/**
 * What happened to a device and what it answered (plan 17, B-18, S-89): every fact, oldest first,
 * and the answers given from it, newest first, each leading to its session on the trail — the plan
 * 14 one when it exists, `/audit?sessionId=` until then. Answers from before the trail recorded the
 * device are attributed to none, and the panel says so rather than leaving the gap unexplained.
 */
export function DeviceHistorySection({
  deviceId,
}: {
  readonly deviceId: string;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const history = useDeviceHistory(deviceId);

  return (
    <section className="flex flex-col gap-2" aria-labelledby="device-history-heading">
      <h3 id="device-history-heading" className="text-ui font-ui-strong">
        {t('devices.history.title')}
      </h3>

      <LoadStatus
        isLoading={history.isLoading}
        loadingLabel={t('devices.history.loading')}
        error={history.error}
        onRetry={history.reload}
        rows={3}
      />

      {!history.isLoading && history.error === null && (
        <>
          <h4 className="text-ui-sm font-ui-strong">{t('devices.history.facts')}</h4>
          <ol className="flex flex-col gap-1 text-ui-sm">
            {history.facts.map((fact) => (
              <li key={fact.id} className="flex flex-wrap justify-between gap-x-2">
                <span>{factLabel(fact, t)}</span>
                <time dateTime={fact.at} className="text-muted-foreground">
                  {instantOf(fact.at, i18n.language)}
                </time>
              </li>
            ))}
          </ol>

          <h4 className="text-ui-sm font-ui-strong">{t('devices.history.answers')}</h4>
          {history.answers.length === 0 ? (
            <p className="text-ui-sm text-muted-foreground">{t('devices.history.noAnswers')}</p>
          ) : (
            <ol className="flex flex-col gap-1.5 text-ui-sm">
              {history.answers.map((answer) => (
                <li key={answer.id} className="flex flex-col">
                  <span>
                    {t('devices.history.answer', {
                      decision: t(DECISION_KEYS[answer.decision]),
                      kind: kindShortName(answer.kind, t),
                    })}
                  </span>
                  <span className="flex flex-wrap gap-x-2 text-muted-foreground">
                    <time dateTime={answer.at}>{instantOf(answer.at, i18n.language)}</time>
                    <Link
                      to="/audit"
                      search={{ sessionId: answer.sessionId }}
                      className="underline underline-offset-4"
                    >
                      {t('devices.history.openTrail')}
                    </Link>
                  </span>
                </li>
              ))}
            </ol>
          )}
          <p className="text-ui-xs text-muted-foreground">{t('devices.history.notAttributed')}</p>
          <LoadMore
            hasMore={history.hasMore}
            isLoading={history.isLoadingMore}
            error={history.moreError}
            onLoadMore={history.loadMore}
            label={t('devices.history.loadMore')}
            loadingLabel={t('devices.history.loadingMore')}
          />
        </>
      )}
    </section>
  );
}
