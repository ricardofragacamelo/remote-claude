import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/components/EmptyState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { agoFrom } from '@/shared/lib/relative-time';
import type { RateLimits } from '../hooks/useRateLimits';
import { orderedByKind } from '../lib/rate-limit-labels';
import { clockTime } from '../lib/rate-limit-time';
import type { RateLimitWindow } from '../types/rate-limits';
import { RateLimitBar } from './RateLimitBar';

/**
 * The account's rate-limit windows in their states (plan 16, D-09, B-21, S-80): loading, failed with
 * "try again", an account without plan limits — explained, never an error —, no reading yet, and the
 * windows, each with its bar, and when they were seen. With a zone, the resets and the reading are
 * also written as a time in it; never real-time.
 */
export function RateLimitWindows({
  limits,
  timeZone,
}: {
  readonly limits: RateLimits;
  readonly timeZone?: string;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { windows, isLoading, error, retry, applicable } = limits;
  const ordered = orderedByKind(windows);
  const settled = !isLoading && error === null;

  return (
    <>
      <LoadStatus
        isLoading={isLoading}
        loadingLabel={t('engines.claude.usage.loading')}
        error={error}
        onRetry={retry}
        rows={3}
      />
      {settled && applicable === false && (
        <EmptyState
          title={t('engines.claude.usage.notApplicableTitle')}
          description={t('engines.claude.usage.notApplicableBody')}
        />
      )}
      {settled && applicable !== false && ordered.length === 0 && (
        <EmptyState
          title={t('engines.claude.usage.noneTitle')}
          description={t('engines.claude.usage.noneBody')}
        />
      )}
      {applicable !== false && ordered.length > 0 && (
        <div className="flex flex-col gap-4">
          {ordered.map((window) => (
            <RateLimitBar key={window.kind} window={window} timeZone={timeZone} />
          ))}
          <LastSeen windows={ordered} timeZone={timeZone} />
        </div>
      )}
    </>
  );
}

/**
 * When the windows were last seen — given at least one: a while ago, or, with a zone, the hour; never
 * real time.
 */
function LastSeen({
  windows,
  timeZone,
}: {
  readonly windows: readonly RateLimitWindow[];
  readonly timeZone: string | undefined;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const lastSeen = windows.reduce(
    (latest, window) => (window.observedAt > latest ? window.observedAt : latest),
    '',
  );

  return (
    <p className="text-ui-xs text-muted-foreground">
      {timeZone === undefined
        ? t('engines.claude.usage.lastSeen', { when: agoFrom(lastSeen, new Date(), i18n.language) })
        : t('engines.claude.usage.seenAt', { time: clockTime(lastSeen, i18n.language, timeZone) })}
    </p>
  );
}
