import { useLayoutEffect, useMemo, useRef } from 'react';
import type { RefObject } from 'react';
import { ArrowDownToLine } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { ContextMenuAction } from '@/shared/components/ContextMenuActionItems';
import { useRowHeight, useVirtualRows } from '@/shared/hooks/useVirtualRows';
import { useFollowScroll } from '../hooks/useFollowScroll';
import type { LogEntry, LogRow } from '../types/logs';
import { LogDivider } from './LogDivider';
import { LogLine } from './LogLine';
import type { RowClock } from './LogLine';

/** A line to bring into view and focus — a new `token` asks again for the same line. */
export interface LineFocus {
  readonly index: number;
  readonly token: number;
}

export interface LogListProps {
  readonly rows: readonly LogRow[];
  readonly expanded: string | null;
  readonly wrap: boolean;
  readonly clock: RowClock;

  /** Lines the live follow ever brought — what "N new lines" counts. */
  readonly received: number;
  readonly focus: LineFocus | null;
  readonly label: string;

  /** What holds the list — where the arrows of the keyboard find the lines. */
  readonly listRef?: RefObject<HTMLUListElement | null>;
  actionsFor(entry: LogEntry): readonly ContextMenuAction[];
  onToggle(key: string): void;
  onTrace(traceId: string): void;
}

/** How many lines tall a row is: one, or three while the lines wrap — fixed, so the window is computed. */
const WRAPPED_LINES = 3;

/**
 * The list of the backend's log (plan 18, B-17, B-19): **virtualized** — twenty thousand lines cost
 * what a screenful does, and the DOM holds only what is on screen and a margin (S-59) —, following
 * the end while the person is at it, and saying how many lines arrived once they scrolled up to read
 * (S-66). The row the keyboard is on is always drawn, so the arrows never lose it.
 */
export function LogList({
  rows,
  expanded,
  wrap,
  clock,
  received,
  focus,
  label,
  listRef,
  actionsFor,
  onToggle,
  onTrace,
}: LogListProps): React.JSX.Element {
  const { t } = useTranslation();
  const scroller = useRef<HTMLDivElement | null>(null);
  const rowHeight = useRowHeight() * (wrap ? WRAPPED_LINES : 1);
  const keys = useMemo(() => rows.map((row) => row.key), [rows]);
  const windowed = useVirtualRows(rows.length, rowHeight, scroller);
  const follow = useFollowScroll(scroller, keys, received, rowHeight);

  useLayoutEffect(() => {
    const element = scroller.current;

    if (focus === null || element === null) {
      return;
    }

    bringIntoView(element, focus.index, rowHeight);
    element.querySelector<HTMLElement>(`[data-log-row="${String(focus.index)}"]`)?.focus();
  }, [focus, rowHeight]);

  const drawn = drawnIndexes(windowed, focus?.index ?? null, rows.length);

  return (
    <div className="relative flex min-h-0 flex-col">
      <div
        ref={scroller}
        className="h-[60dvh] min-h-64 overflow-y-auto rounded-md border border-border"
        onScroll={(event) => {
          windowed.onScroll(event);
          follow.onScroll(event);
        }}
      >
        <ul
          ref={listRef}
          aria-label={label}
          className="relative"
          style={{ height: rows.length * rowHeight }}
        >
          {drawn.map((index) => {
            const row = rows[index] as LogRow;
            const style = { top: index * rowHeight, height: rowHeight };

            return row.kind === 'entry' ? (
              <LogLine
                key={row.key}
                entry={row.entry}
                index={index}
                count={rows.length}
                style={style}
                clock={clock}
                expanded={expanded === row.key}
                wrap={wrap}
                actions={actionsFor(row.entry)}
                onToggle={() => {
                  onToggle(row.key);
                }}
                onTrace={onTrace}
              />
            ) : (
              <LogDivider
                key={row.key}
                row={row}
                index={index}
                count={rows.length}
                style={style}
                locale={clock.locale}
              />
            );
          })}
        </ul>
      </div>
      {follow.unseen > 0 && (
        <button
          type="button"
          className="absolute right-4 bottom-3 inline-flex min-h-touch items-center gap-1 rounded-full bg-primary px-3 text-ui-sm text-primary-foreground shadow md:min-h-8"
          onClick={follow.toEnd}
        >
          <ArrowDownToLine className="size-4" aria-hidden />
          {t('diagnostics.logs.newLines', { count: follow.unseen })}
        </button>
      )}
    </div>
  );
}

/** The rows to draw: the window, and the row the keyboard is on wherever it is. */
function drawnIndexes(
  windowed: { readonly start: number; readonly end: number },
  focused: number | null,
  count: number,
): readonly number[] {
  const indexes = Array.from(
    { length: windowed.end - windowed.start },
    (_, at) => windowed.start + at,
  );
  const outside = focused !== null && focused < count && !indexes.includes(focused);

  return outside ? [...indexes, focused] : indexes;
}

/** Scrolls just enough for row `index` to be on screen. */
function bringIntoView(element: HTMLElement, index: number, rowHeight: number): void {
  const top = index * rowHeight;
  const bottom = top + rowHeight;

  if (top < element.scrollTop) {
    element.scrollTop = top;
  } else if (bottom > element.scrollTop + element.clientHeight) {
    element.scrollTop = bottom - element.clientHeight;
  }
}
