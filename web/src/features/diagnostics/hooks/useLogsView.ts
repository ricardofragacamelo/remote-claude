import { useEffect, useMemo, useRef, useState } from 'react';
import type { RefObject } from 'react';

import { useCopy } from '@/shared/hooks/useCopy';
import type { Copy } from '@/shared/hooks/useCopy';
import { lineActions } from '../lib/log-actions';
import type { LineActionHandlers } from '../lib/log-actions';
import { hasFilters, toLogFilter, withTerm } from '../lib/log-filter';
import { lineJson } from '../lib/log-format';
import { entriesOf } from '../lib/log-view';
import { logsSearchKey } from '../lib/logs-search';
import type { LogsSearch } from '../lib/logs-search';
import type { LogEntry, LogFilter, TimeMode } from '../types/logs';
import { useLogCommands } from './useLogCommands';
import { useLogExport } from './useLogExport';
import type { LogExport } from './useLogExport';
import { useLogQuery } from './useLogQuery';
import type { LogQuery } from './useLogQuery';
import { useLogTail } from './useLogTail';
import type { LogTail } from './useLogTail';

/** A request to bring something into view and focus it — a new `token` asks again. */
export interface FocusRequest {
  readonly index: number;
  readonly token: number;
}

/** Everything the operator's view of the log is, and does. */
export interface LogsView {
  readonly filter: LogFilter;
  readonly query: LogQuery;
  readonly tail: LogTail;
  readonly following: boolean;
  readonly expanded: string | null;
  readonly expandedEntry: LogEntry | null;
  readonly traceId: string | null;
  readonly wrap: boolean;
  readonly mode: TimeMode;
  readonly levelsOpen: boolean;
  readonly filtersOpen: boolean;
  readonly focus: FocusRequest | null;
  readonly exporter: LogExport;
  readonly copier: Copy;
  readonly searchInput: RefObject<HTMLInputElement | null>;
  readonly levelSelect: RefObject<HTMLSelectElement | null>;
  toggleFollow(): void;
  toggleLine(key: string): void;
  closeLine(): void;
  openTrace(traceId: string | null): void;
  setWrap(wrap: boolean): void;
  setMode(mode: TimeMode): void;
  setLevelsOpen(open: boolean): void;
  setFiltersOpen(open: boolean): void;
  copyVisible(): void;
  copyLink(): void;
  actionsFor(entry: LogEntry): ReturnType<typeof lineActions>;
}

/** What the view needs from the screen around it. */
export interface LogsViewInput {
  readonly search: LogsSearch;
  onSearch(next: LogsSearch): void;
  readonly viewLink: string;

  /** Whether the filters are in the page (from `md` up) or in a sheet. */
  readonly desktop: boolean;
}

/** A token after `previous` — a new request for the same thing. */
function next(previous: FocusRequest | null, index: number): FocusRequest {
  return { index, token: (previous?.token ?? 0) + 1 };
}

/**
 * The operator's view of the backend's log (plan 18, B-16…B-22): the filter of the address, the
 * pages and the live follow folded into one list, the open line and the open trace, how the lines
 * read, export and copy, the context menu of a line, and the commands of the screen — one place, so
 * the components only draw.
 */
export function useLogsView({ search, onSearch, viewLink, desktop }: LogsViewInput): LogsView {
  const filter = useMemo(() => toLogFilter(search), [search]);
  const query = useLogQuery(filter, logsSearchKey(search), true);
  const view = query.view;
  const [following, setFollowing] = useState(false);
  const tail = useLogTail(following, {
    filter,
    viewKey: view.key,
    generation: query.generation,
    ready: view.status === 'ready' && !view.disabled,
    lastCursor: view.lastCursor,
    append: query.append,
    reset: query.reset,
    reload: query.reload,
  });
  const [expanded, setExpanded] = useState<string | null>(null);
  const [traceId, setTraceId] = useState<string | null>(null);
  const [wrap, setWrap] = useState(false);
  const [mode, setMode] = useState<TimeMode>('local');
  const [levelsOpen, setLevelsOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [focus, setFocus] = useState<FocusRequest | null>(null);
  const [searchFocus, setSearchFocus] = useState(0);
  const [levelFocus, setLevelFocus] = useState(0);
  const exporter = useLogExport(filter);
  const copier = useCopy();
  const searchInput = useRef<HTMLInputElement | null>(null);
  const levelSelect = useRef<HTMLSelectElement | null>(null);

  // Once what it opens is on screen — the sheet of the filters, the panel of the levels.
  useEffect(() => {
    if (searchFocus > 0) searchInput.current?.focus();
  }, [searchFocus]);
  useEffect(() => {
    if (levelFocus > 0) levelSelect.current?.focus();
  }, [levelFocus]);

  const expandedRow = view.rows.find((row) => row.key === expanded);
  const toggleLine = (key: string): void => {
    setExpanded((open) => (open === key ? null : key));
  };

  const handlers: LineActionHandlers = {
    copy: copier.copy,
    filterTrace: (id) => {
      onSearch({ ...search, traceId: id });
    },
    filterModule: (module) => {
      onSearch({ ...search, module });
    },
    filterOp: (op) => {
      onSearch({ ...search, op });
    },
    excludeModule: (module) => {
      onSearch({ ...search, q: withTerm(search.q, `!${module}`) });
    },
    openTrace: setTraceId,
  };

  useLogCommands({
    count: view.rows.length,
    hasFilters: hasFilters(search),
    traceOpen: traceId !== null,
    focusSearch: () => {
      if (!desktop) setFiltersOpen(true);
      setSearchFocus((token) => token + 1);
    },
    toggleFollow: () => {
      setFollowing((now) => !now);
    },
    focusLine: (index) => {
      setFocus((previous) => next(previous, index));
    },
    toggleLine: (index) => {
      const row = view.rows[index];
      if (row?.kind === 'entry') toggleLine(row.key);
    },
    closeTrace: () => {
      setTraceId(null);
    },
    clearFilters: () => {
      onSearch({});
    },
    exportView: exporter.run,
    setBackendLevel: () => {
      setLevelsOpen(true);
      setLevelFocus((token) => token + 1);
    },
  });

  return {
    filter,
    query,
    tail,
    following,
    expanded,
    expandedEntry: expandedRow?.kind === 'entry' ? expandedRow.entry : null,
    traceId,
    wrap,
    mode,
    levelsOpen,
    filtersOpen,
    focus,
    exporter,
    copier,
    searchInput,
    levelSelect,
    toggleFollow: () => {
      setFollowing((now) => !now);
    },
    toggleLine,
    closeLine: () => {
      setExpanded(null);
    },
    openTrace: setTraceId,
    setWrap,
    setMode,
    setLevelsOpen,
    setFiltersOpen,
    copyVisible: () => {
      copier.copy(entriesOf(view.rows).map(lineJson).join('\n'));
    },
    copyLink: () => {
      copier.copy(viewLink);
    },
    actionsFor: (entry) => lineActions(entry, handlers),
  };
}
