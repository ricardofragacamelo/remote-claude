import type { AppError } from '@/shared/api/errors';
import type { LogBatch, LogEntry, LogPage, LogResetReason, LogRow } from '../types/logs';

/**
 * The most lines the view holds (plan 18, B-19, S-68): past it, the oldest leave, the screen says
 * how many, and "older" reads them back. The ceiling of an export, so a view is never larger than
 * the file it can become.
 */
export const VIEW_CAP = 20_000;

/** Where the view of one filter stands. */
export interface LogView {
  /** The view this is — the filter's key; an answer for another one is not this view's (S-62). */
  readonly key: string;
  readonly status: 'loading' | 'ready' | 'failed';
  readonly error: AppError | null;
  readonly rows: readonly LogRow[];

  /** The cursors of the lines on screen — a line that arrives twice is drawn once (S-71). */
  readonly seen: ReadonlySet<string>;

  /** Send as `before` for the lines before the first row; `null` at the oldest held. */
  readonly prevCursor: string | null;

  /** Send as `after` for the lines after the last row; `null` at the newest. */
  readonly nextCursor: string | null;

  /** The newest line of the buffer at the last answer — what a live follow starts after. */
  readonly lastCursor: string | null;

  /** Lines that left the view for its ceiling. */
  readonly trimmed: number;

  /** The buffer is switched off in this installation. */
  readonly disabled: boolean;

  /** Numbers the dividers, so each has a key of its own. */
  readonly serial: number;

  /** Lines the live follow brought, ever — what "N new lines" counts from, past the ceiling too. */
  readonly received: number;
}

/** What changes a view. Every action names the view it is for, and a stale one changes nothing. */
export type LogViewAction =
  | { readonly type: 'load'; readonly key: string }
  | { readonly type: 'page'; readonly key: string; readonly page: LogPage }
  | { readonly type: 'failed'; readonly key: string; readonly error: AppError }
  | { readonly type: 'older'; readonly key: string; readonly page: LogPage }
  | { readonly type: 'newer'; readonly key: string; readonly page: LogPage }
  | {
      readonly type: 'appended';
      readonly key: string;
      readonly batch: LogBatch;
      readonly at: string;
    }
  | {
      readonly type: 'reset';
      readonly key: string;
      readonly reason: LogResetReason;
      readonly at: string;
    };

/** A view of `key` that is still loading. */
export function emptyView(key: string): LogView {
  return {
    key,
    status: 'loading',
    error: null,
    rows: [],
    seen: new Set(),
    prevCursor: null,
    nextCursor: null,
    lastCursor: null,
    trimmed: 0,
    disabled: false,
    serial: 0,
    received: 0,
  };
}

/** The lines not yet on screen, as rows — each once, even when two answers carry it. */
function fresh(
  seen: ReadonlySet<string>,
  entries: readonly LogEntry[],
): { readonly rows: LogRow[]; readonly seen: Set<string> } {
  const next = new Set(seen);
  const rows: LogRow[] = [];

  for (const entry of entries) {
    if (!next.has(entry.cursor)) {
      next.add(entry.cursor);
      rows.push({ kind: 'entry', key: entry.cursor, entry });
    }
  }

  return { rows, seen: next };
}

/**
 * The view within its ceiling: the oldest rows leave, the count says how many lines, and "older"
 * starts again from the first line kept.
 */
export function capped(view: LogView, cap: number): LogView {
  const excess = view.rows.length - cap;

  if (excess <= 0) {
    return view;
  }

  const gone = view.rows.slice(0, excess);
  const rows = view.rows.slice(excess);
  const seen = new Set(view.seen);
  let lines = 0;

  for (const row of gone) {
    if (row.kind === 'entry') {
      seen.delete(row.key);
      lines += 1;
    }
  }

  const first = rows.find((row) => row.kind === 'entry');

  return {
    ...view,
    rows,
    seen,
    trimmed: view.trimmed + lines,
    prevCursor: first === undefined ? view.prevCursor : first.key,
  };
}

/** A divider of the follow, after what is on screen. */
function withDivider(view: LogView, divider: (key: string) => LogRow): LogView {
  const serial = view.serial + 1;

  return { ...view, serial, rows: [...view.rows, divider(`divider-${String(serial)}`)] };
}

function firstPage(view: LogView, page: LogPage): LogView {
  const { rows, seen } = fresh(new Set(), page.entries);

  return {
    ...emptyView(view.key),
    status: 'ready',
    rows,
    seen,
    prevCursor: page.prevCursor,
    nextCursor: page.nextCursor,
    lastCursor: page.lastCursor,
    disabled: page.disabled === true,
  };
}

function appended(view: LogView, batch: LogBatch, at: string): LogView {
  const divided =
    batch.gap > 0 ? withDivider(view, (key) => ({ kind: 'gap', key, count: batch.gap, at })) : view;
  const { rows, seen } = fresh(divided.seen, batch.entries);

  return {
    ...divided,
    rows: [...divided.rows, ...rows],
    seen,
    lastCursor: batch.lastCursor,
    nextCursor: null,
    received: divided.received + rows.length,
  };
}

function step(view: LogView, action: Exclude<LogViewAction, { type: 'load' }>): LogView {
  switch (action.type) {
    case 'page':
      return firstPage(view, action.page);
    case 'failed':
      return { ...view, status: 'failed', error: action.error };
    case 'older': {
      const { rows, seen } = fresh(view.seen, action.page.entries);
      return { ...view, rows: [...rows, ...view.rows], seen, prevCursor: action.page.prevCursor };
    }
    case 'newer': {
      const { rows, seen } = fresh(view.seen, action.page.entries);
      return {
        ...view,
        rows: [...view.rows, ...rows],
        seen,
        nextCursor: action.page.nextCursor,
        lastCursor: action.page.lastCursor,
      };
    }
    case 'appended':
      return appended(view, action.batch, action.at);
    case 'reset':
      return withDivider(view, (key) => ({
        kind: 'reset',
        key,
        reason: action.reason,
        at: action.at,
      }));
  }
}

/**
 * The view of the backend's log — the pages read, the lines followed live, the dividers between
 * them — as one reducer, so a page and a lot of the follow never step on each other (plan 18, B-16,
 * B-19). An action for a view that is no longer the one on screen is an answer that arrived after
 * the filter changed: it is dropped, never mixed in (S-62).
 */
export function logViewReducer(view: LogView, action: LogViewAction, cap = VIEW_CAP): LogView {
  if (action.type === 'load') {
    return emptyView(action.key);
  }

  if (action.key !== view.key) {
    return view;
  }

  return capped(step(view, action), cap);
}

/** The lines on screen, oldest first — what "copy the visible lines" copies. */
export function entriesOf(rows: readonly LogRow[]): readonly LogEntry[] {
  return rows.flatMap((row) => (row.kind === 'entry' ? [row.entry] : []));
}
