import { RefreshCw, ScrollText } from 'lucide-react';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { LearnMore } from '@/shared/components/LearnMore';
import { helpAnchorOf } from '../lib/health-items';
import { isProblem } from '../lib/health-view';
import type { HealthItem } from '../types/health';
import { HealthStatusChip } from './HealthStatusChip';

export interface HealthCheckCardProps {
  readonly item: HealthItem;

  /** Already translated — what the check is called. */
  readonly title: string;

  /** This one is being checked again. */
  readonly running: boolean;

  /** Any run is in flight — the others wait for it. */
  readonly busy: boolean;
  onCheck(id: string): void;

  /** The trace of the run, for an operator's "see in the logs" — `null` for anybody else. */
  readonly traceId: string | null;
}

/**
 * One check of the health (plan 18, B-29, S-109): its state, what it measures, what it found — and,
 * when it asks something of somebody, why it matters and what to do, translated, with the command or
 * the screen to go to; its details on demand; "check only this one"; and for an operator, the lines
 * of the backend of that run.
 */
export function HealthCheckCard({
  item,
  title,
  running,
  busy,
  onCheck,
  traceId,
}: HealthCheckCardProps): React.JSX.Element {
  const { t } = useTranslation();
  const anchor = helpAnchorOf(item);
  const problem = isProblem(item.status);

  return (
    <li
      className="flex flex-col gap-2 rounded-md border border-border p-3"
      aria-busy={running}
      data-status={item.status}
    >
      <div className="flex flex-wrap items-center gap-2">
        <HealthStatusChip status={item.status} />
        <h3 className="text-ui font-ui-strong">{title}</h3>
        <div className="ml-auto flex items-center gap-1">
          {anchor !== null && <LearnMore section={anchor} topic={title} />}
          <IconButton
            icon={RefreshCw}
            label={t('diagnostics.health.checkOne', { name: title })}
            disabled={busy}
            onClick={() => {
              onCheck(item.id);
            }}
          />
        </div>
      </div>
      <p className="text-ui">{t(item.messageKey, item.params)}</p>
      {problem && item.fixKey !== undefined && (
        <p className="text-ui-sm">
          <span className="font-ui-strong">{t('diagnostics.health.whatToDo')}</span>{' '}
          {t(item.fixKey, item.params)}
        </p>
      )}
      <HealthCheckFooter item={item} traceId={traceId} />
    </li>
  );
}

/** The details of what the check measured, and the operator's way to the lines of the run. */
function HealthCheckFooter({
  item,
  traceId,
}: {
  readonly item: HealthItem;
  readonly traceId: string | null;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const details = item.details;

  if (details === undefined && traceId === null) {
    return null;
  }

  return (
    <div className="flex flex-col gap-1 text-ui-sm">
      {details !== undefined && (
        <details>
          <summary className="cursor-pointer text-muted-foreground">
            {t('diagnostics.health.details', { ms: item.durationMs })}
          </summary>
          <pre className="mt-1 overflow-x-auto rounded-sm bg-muted p-2 font-code text-ui-xs">
            {JSON.stringify(details, null, 2)}
          </pre>
        </details>
      )}
      {traceId !== null && (
        <Link
          to="/diagnostics/logs"
          search={{ traceId }}
          className="inline-flex min-h-touch items-center gap-1 self-start underline underline-offset-4 md:min-h-0"
        >
          <ScrollText className="size-3.5" aria-hidden />
          {t('diagnostics.health.seeLogs')}
        </Link>
      )}
    </div>
  );
}
