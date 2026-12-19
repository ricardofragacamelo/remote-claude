import { useEffect, useState } from 'react';
import { ChevronDown, ChevronRight, Maximize2, ZoomIn, ZoomOut } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun } from '@remote-claude/contracts';

import { IconButton } from '@/shared/components/IconButton';
import { cn } from '@/shared/lib/utils';
import { keyOf, STEP_STATUS_KEYS } from '../lib/labels';
import { ganttRows, spanOf, ZOOM_MAX, ZOOM_MIN, zoomed } from '../lib/run-gantt';
import type { GanttRow } from '../lib/run-gantt';

/** The colour of each state — always beside its word, never alone (D-14). */
const BAR_TONES: Readonly<Record<string, string>> = {
  succeeded: 'bg-success',
  failed: 'bg-destructive',
  running: 'bg-primary',
  waiting: 'bg-warning',
  skipped: 'bg-muted-foreground/40',
  cancelled: 'bg-muted-foreground/40',
  pending: 'bg-muted-foreground/20',
};

/** A run still on: what moves the bar of the step running, a second at a time (S-124). */
const LIVE = new Set(['queued', 'running', 'waiting', 'paused']);

/** Now, ticking every second while [live] — the clock of a run in course. */
function useNow(live: boolean): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) {
      return undefined;
    }
    const timer = setInterval(() => {
      setNow(Date.now());
    }, 1_000);
    return () => {
      clearInterval(timer);
    };
  }, [live]);
  return now;
}

/** A duration in words short enough for a bar: `1.2 s`, `3 min 4 s`. */
function durationText(ms: number): string {
  if (ms < 60_000) {
    return `${(ms / 1_000).toFixed(1)} s`;
  }
  const minutes = Math.floor(ms / 60_000);
  return `${String(minutes)} min ${String(Math.round((ms % 60_000) / 1_000))} s`;
}

/** The name of a row: the step, its batch, or how many batches a gathered row holds. */
function useRowName(): (row: GanttRow) => string {
  const { t } = useTranslation();
  return (row) => {
    if (row.group !== null) {
      return t('workflow.gantt.gathered', { step: row.step, count: row.count });
    }
    return row.item === null
      ? row.step
      : t('workflow.gantt.batch', { step: row.step, item: row.item });
  };
}

/** One row: its name — a button for a gathered one — and its bar on the axis. */
function Row({
  row,
  span,
  onToggle,
}: {
  readonly row: GanttRow;
  readonly span: number;
  onToggle(step: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const name = useRowName()(row);
  const status = t(keyOf(STEP_STATUS_KEYS, row.status, 'workflow.stepStatus.unknown'));
  const duration = durationText(row.to - row.from);
  return (
    <div role="listitem" className="grid grid-cols-[10rem_1fr] items-center gap-2 py-0.5">
      {row.group === null ? (
        <span className={cn('truncate text-ui-xs', row.item !== null && 'pl-4')} title={name}>
          {name}
        </span>
      ) : (
        <button
          type="button"
          aria-expanded={row.group === 'open'}
          className="flex items-center gap-1 truncate text-left text-ui-xs font-ui-strong"
          onClick={() => {
            onToggle(row.step);
          }}
        >
          {row.group === 'open' ? (
            <ChevronDown aria-hidden className="size-3" />
          ) : (
            <ChevronRight aria-hidden className="size-3" />
          )}
          {name}
        </button>
      )}
      <div className="relative h-5">
        <div
          aria-label={t('workflow.gantt.bar', { name, status, duration })}
          role="img"
          data-status={row.status}
          className={cn(
            'absolute top-0.5 h-4 min-w-1 rounded-sm',
            BAR_TONES[row.status],
            row.waiting &&
              'bg-[repeating-linear-gradient(45deg,transparent_0_4px,var(--color-background)_4px_8px)]',
          )}
          style={{
            left: `${String((row.from / span) * 100)}%`,
            width: `${String(((row.to - row.from) / span) * 100)}%`,
          }}
        />
      </div>
    </div>
  );
}

/** One row of the table a screen reader reads in place of the bars (S-127). */
function TableRow({ row }: { readonly row: GanttRow }): React.JSX.Element {
  const { t } = useTranslation();
  const nameOf = useRowName();
  return (
    <tr>
      <th scope="row">{nameOf(row)}</th>
      <td>{t(keyOf(STEP_STATUS_KEYS, row.status, 'workflow.stepStatus.unknown'))}</td>
      <td>{durationText(row.from)}</td>
      <td>{durationText(row.to - row.from)}</td>
    </tr>
  );
}

/**
 * The timeline of a run (plan 42, B-22, D-14): a Gantt in CSS — a row per step and per batch, the bar
 * from its start to its end in the colour of its state, a wait in its own texture, the axis from the
 * start of the run —, zoomed and framed again, the batches gathered by step past 200 rows, growing
 * while the run goes on, and the same as a table for a screen reader (S-120…S-127).
 */
export function RunGantt({ run }: { readonly run: WorkflowRun }): React.JSX.Element {
  const { t } = useTranslation();
  const now = useNow(LIVE.has(run.status));
  const [zoom, setZoom] = useState(ZOOM_MIN);
  const [opened, setOpened] = useState<ReadonlySet<string>>(new Set());
  const rows = ganttRows(run, now, opened);
  const span = spanOf(rows);
  if (rows.length === 0) {
    return <p className="text-ui-sm text-muted-foreground">{t('workflow.gantt.empty')}</p>;
  }
  const toggle = (step: string): void => {
    setOpened((current) => {
      const next = new Set(current);
      if (!next.delete(step)) {
        next.add(step);
      }
      return next;
    });
  };
  return (
    <section aria-label={t('workflow.gantt.title')} className="flex min-h-0 flex-col gap-2">
      <div className="flex items-center gap-1">
        <IconButton
          icon={ZoomOut}
          label={t('workflow.gantt.zoomOut')}
          disabled={zoom <= ZOOM_MIN}
          onClick={() => {
            setZoom((current) => zoomed(current, 0.5));
          }}
        />
        <span className="w-10 text-center text-ui-xs tabular-nums">
          {t('workflow.gantt.zoom', { zoom })}
        </span>
        <IconButton
          icon={ZoomIn}
          label={t('workflow.gantt.zoomIn')}
          disabled={zoom >= ZOOM_MAX}
          onClick={() => {
            setZoom((current) => zoomed(current, 2));
          }}
        />
        <IconButton
          icon={Maximize2}
          label={t('workflow.gantt.fit')}
          onClick={() => {
            setZoom(ZOOM_MIN);
          }}
        />
        <span className="ml-auto text-ui-xs text-muted-foreground">
          {t('workflow.gantt.span', { duration: durationText(span) })}
        </span>
      </div>
      <div className="min-h-0 overflow-auto">
        <div role="list" style={{ width: `${String(zoom * 100)}%`, minWidth: '100%' }}>
          {rows.map((row) => (
            <Row key={row.key} row={row} span={span} onToggle={toggle} />
          ))}
        </div>
      </div>
      <table className="sr-only">
        <caption>{t('workflow.gantt.title')}</caption>
        <thead>
          <tr>
            <th scope="col">{t('workflow.gantt.step')}</th>
            <th scope="col">{t('workflow.gantt.state')}</th>
            <th scope="col">{t('workflow.gantt.start')}</th>
            <th scope="col">{t('workflow.gantt.duration')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <TableRow key={row.key} row={row} />
          ))}
        </tbody>
      </table>
    </section>
  );
}
