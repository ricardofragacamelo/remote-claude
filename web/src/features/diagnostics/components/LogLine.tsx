import { useTranslation } from 'react-i18next';
import type { CSSProperties } from 'react';

import { ContextMenuActionItems } from '@/shared/components/ContextMenuActionItems';
import type { ContextMenuAction } from '@/shared/components/ContextMenuActionItems';
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuTrigger,
} from '@/shared/components/ui/context-menu';
import { cn } from '@/shared/lib/utils';
import { formatTime, shortTrace } from '../lib/log-format';
import type { LogEntry, TimeMode } from '../types/logs';
import { LevelChip } from './LevelChip';

/** How a row reads its time. */
export interface RowClock {
  readonly mode: TimeMode;
  readonly locale: string;
  readonly now: Date;
}

export interface LogLineProps {
  readonly entry: LogEntry;
  readonly index: number;
  readonly count: number;
  readonly style: CSSProperties;
  readonly clock: RowClock;
  readonly expanded: boolean;
  readonly wrap: boolean;
  readonly actions: readonly ContextMenuAction[];
  onToggle(index: number): void;
  onTrace(traceId: string): void;
}

/**
 * One line of the backend's log, dense, in the mould of the Output panel (plan 18, B-17, S-58): the
 * time, the level, the module, the operation, the message, the duration and the short trace — the
 * line itself opens it, the trace opens its chain, and the context menu does the rest (S-77).
 */
export function LogLine({
  entry,
  index,
  count,
  style,
  clock,
  expanded,
  wrap,
  actions,
  onToggle,
  onTrace,
}: LogLineProps): React.JSX.Element {
  const { t } = useTranslation();
  const traceId = entry.traceId;

  return (
    <li
      aria-setsize={count}
      aria-posinset={index + 1}
      style={style}
      className={cn('absolute inset-x-0 flex items-stretch', expanded && 'bg-accent')}
    >
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <button
            type="button"
            data-log-row={index}
            aria-expanded={expanded}
            className="flex min-w-0 flex-1 items-start gap-2 px-2 text-left text-ui-sm hover:bg-accent focus-visible:outline-2 focus-visible:outline-ring"
            onClick={() => {
              onToggle(index);
            }}
          >
            <span className="w-24 shrink-0 font-code text-muted-foreground tabular-nums">
              {formatTime(entry.time, clock.mode, clock.locale, clock.now)}
            </span>
            <LevelChip level={entry.level} />
            <span className="hidden w-24 shrink-0 truncate text-muted-foreground md:inline">
              {entry.module ?? entry.service}
            </span>
            <span className="hidden w-36 shrink-0 truncate font-code md:inline">
              {entry.op ?? ''}
            </span>
            <span className={cn('min-w-0 flex-1', wrap ? 'line-clamp-3 break-all' : 'truncate')}>
              {entry.msg}
            </span>
            {entry.durationMs !== undefined && (
              <span className="shrink-0 font-code text-muted-foreground tabular-nums">
                {t('diagnostics.logs.duration', { ms: entry.durationMs })}
              </span>
            )}
          </button>
        </ContextMenuTrigger>
        <ContextMenuContent aria-label={t('diagnostics.logs.lineMenu')}>
          <ContextMenuActionItems actions={actions} />
        </ContextMenuContent>
      </ContextMenu>
      {traceId !== undefined && (
        <button
          type="button"
          aria-label={t('diagnostics.logs.openTrace', { traceId })}
          className="shrink-0 px-1 font-code text-ui-xs text-muted-foreground underline-offset-2 hover:underline"
          onClick={() => {
            onTrace(traceId);
          }}
        >
          {shortTrace(traceId)}
        </button>
      )}
    </li>
  );
}
