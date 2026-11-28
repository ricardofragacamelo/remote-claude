import { Filter } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { LoadStatus } from '@/shared/components/LoadStatus';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/shared/components/ui/sheet';
import { cn } from '@/shared/lib/utils';
import { useTrace } from '../hooks/useTrace';
import { formatTime } from '../lib/log-format';
import { isFailure } from '../lib/log-trace';
import type { TraceLayer } from '../lib/log-trace';
import type { TimeMode } from '../types/logs';
import { LevelChip } from './LevelChip';

/** The name of each layer, translated — named in full so the i18n check sees each one. */
const LAYER_KEYS: Readonly<Record<TraceLayer, string>> = {
  edge: 'diagnostics.trace.layerEdge',
  application: 'diagnostics.trace.layerApplication',
  database: 'diagnostics.trace.layerDatabase',
  engine: 'diagnostics.trace.layerEngine',
};

export interface TraceDrawerProps {
  /** The trace open — `null` while the drawer is closed. */
  readonly traceId: string | null;
  readonly locale: string;
  readonly mode: TimeMode;
  onClose(): void;
  onFilter(traceId: string): void;
}

/**
 * The chain of one `traceId` (plan 18, B-20, S-72): the time line of its lines by layer — the edge
 * it came in by, the use cases, the database, the engine —, each pair of I/O as a bar proportional to
 * its duration, the operation left **hanging** and the errors highlighted, and "filter the list by
 * this trace". `Esc` closes it.
 */
export function TraceDrawer({
  traceId,
  locale,
  mode,
  onClose,
  onFilter,
}: TraceDrawerProps): React.JSX.Element {
  const { t } = useTranslation();
  const query = useTrace(traceId);
  const chain = query.chain;

  return (
    <Sheet
      open={traceId !== null}
      // Controlled, with no trigger of its own: the only change it ever asks for is to close.
      onOpenChange={onClose}
    >
      <SheetContent side="right" className="flex w-full flex-col gap-3 overflow-y-auto md:max-w-xl">
        <SheetTitle>{t('diagnostics.trace.title')}</SheetTitle>
        <SheetDescription className="font-code break-all">{traceId}</SheetDescription>
        {traceId !== null && (
          <button
            type="button"
            className="inline-flex min-h-touch items-center gap-1 self-start rounded-md border border-border px-2 text-ui-sm hover:bg-accent md:min-h-8"
            onClick={() => {
              onFilter(traceId);
            }}
          >
            <Filter className="size-4" aria-hidden />
            {t('diagnostics.trace.filter')}
          </button>
        )}
        <LoadStatus
          isLoading={query.isLoading}
          loadingLabel={t('diagnostics.trace.loading')}
          error={query.error}
          onRetry={query.reload}
          rows={6}
        />
        {chain !== undefined && chain.layers.length === 0 && (
          <p className="text-ui text-muted-foreground">{t('diagnostics.trace.empty')}</p>
        )}
        {chain !== undefined && chain.layers.length > 0 && (
          <>
            <p className="text-ui-sm text-muted-foreground">
              {t('diagnostics.trace.summary', {
                ms: chain.spanMs,
                errors: chain.errors,
                pending: chain.pending,
              })}
            </p>
            <ul aria-label={t('diagnostics.trace.bars')} className="flex flex-col gap-1">
              {chain.bars.map((bar) => (
                <li key={bar.startCursor} className="flex flex-col gap-0.5 text-ui-sm">
                  <span className="flex items-center gap-2">
                    <span className="font-code">{bar.op}</span>
                    <span className="text-muted-foreground">
                      {bar.pending
                        ? t('diagnostics.trace.pending')
                        : t('diagnostics.logs.duration', { ms: bar.durationMs ?? 0 })}
                    </span>
                  </span>
                  <span className="relative h-2 rounded-sm bg-muted">
                    <span
                      className={cn(
                        'absolute inset-y-0 rounded-sm',
                        bar.pending ? 'bg-warning' : 'bg-primary',
                      )}
                      style={{ left: `${String(bar.offset)}%`, width: `${String(bar.width)}%` }}
                    />
                  </span>
                </li>
              ))}
            </ul>
            {chain.layers.map((group) => (
              <section key={group.layer} className="flex flex-col gap-1">
                <h3 className="text-ui font-ui-strong">{t(LAYER_KEYS[group.layer])}</h3>
                <ol className="flex flex-col gap-0.5">
                  {group.entries.map((entry) => (
                    <li
                      key={entry.cursor}
                      className={cn(
                        'flex flex-wrap items-center gap-2 rounded-sm px-1 text-ui-sm',
                        isFailure(entry) && 'border border-destructive',
                      )}
                    >
                      <span className="font-code text-muted-foreground tabular-nums">
                        {formatTime(entry.time, mode, locale, new Date())}
                      </span>
                      <LevelChip level={entry.level} />
                      <span className="font-code">{entry.op ?? ''}</span>
                      <span className="min-w-0 break-words">{entry.msg}</span>
                    </li>
                  ))}
                </ol>
              </section>
            ))}
          </>
        )}
      </SheetContent>
    </Sheet>
  );
}
