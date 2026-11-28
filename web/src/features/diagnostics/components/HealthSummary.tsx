import { RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import { Button } from '@/shared/components/ui/button';
import type { Health } from '../hooks/useHealth';
import { problemsOf } from '../lib/health-view';
import type { HealthReport } from '../types/health';

/** The time of an instant, in the person's language. */
function timeOf(iso: string, language: string): string {
  return new Date(iso).toLocaleTimeString(language);
}

/** The headline: everything well, or how many items ask something — with when they were checked. */
function Headline({ report }: { readonly report: HealthReport }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const problems = problemsOf(report.items);

  return (
    <div className="flex flex-col gap-1">
      <h2 className="text-lg font-ui-strong">
        {problems === 0
          ? t('diagnostics.health.allWell')
          : t('diagnostics.health.problems', { count: problems })}
      </h2>
      <p className="text-ui-sm text-muted-foreground">
        {t(report.cached ? 'diagnostics.health.checkedAtCached' : 'diagnostics.health.checkedAt', {
          time: timeOf(report.checkedAt, i18n.language),
        })}
      </p>
    </div>
  );
}

/** Why "check again" did not run: the wait the server asked for, or the refusal itself. */
function RunRefusal({ health }: { readonly health: Health }): React.JSX.Element | null {
  const { t } = useTranslation();
  const error = health.runError;

  if (error === null) {
    return null;
  }

  if (error.code === 'RATE_LIMITED') {
    const seconds = Number(error.params['retryAfterSeconds'] ?? 0);
    return (
      <p role="status" className="text-ui-sm">
        {t('diagnostics.health.rateLimited', { seconds })}
      </p>
    );
  }

  return <ErrorState error={error} />;
}

/**
 * The top of the health screen (plan 18, B-29, S-110, S-111): "all is well" or "N problems", when it
 * was checked, and "check again"; and, when the backend does not answer, that it does not — said on
 * this side, with the last check that came still on screen below.
 */
export function HealthSummary({ health }: { readonly health: Health }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const report = health.report;

  return (
    <section
      aria-label={t('diagnostics.health.summaryLabel')}
      className="flex flex-col gap-3 rounded-md border border-border p-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        {report === undefined ? (
          <h2 className="text-lg font-ui-strong">{t('diagnostics.health.notYet')}</h2>
        ) : (
          <Headline report={report} />
        )}
        <Button
          size="touch"
          onClick={health.checkAgain}
          disabled={health.running !== null}
          aria-busy={health.running === 'all'}
        >
          <RefreshCw className="size-4" aria-hidden />
          {t(
            health.running === 'all'
              ? 'diagnostics.health.checking'
              : 'diagnostics.health.checkAgain',
          )}
        </Button>
      </div>
      {health.unreachable && (
        <p role="alert" className="rounded-md border border-destructive/40 p-2 text-ui-sm">
          {report === undefined
            ? t('diagnostics.health.unreachable')
            : t('diagnostics.health.unreachableLast', {
                time: timeOf(report.checkedAt, i18n.language),
              })}
        </p>
      )}
      <RunRefusal health={health} />
    </section>
  );
}
