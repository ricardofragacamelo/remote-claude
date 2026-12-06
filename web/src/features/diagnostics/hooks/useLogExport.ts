import { useCallback, useLayoutEffect, useRef } from 'react';

import type { AppError } from '@/shared/api/errors';
import { useFileExport } from '@/shared/hooks/useFileExport';
import { exportLogs } from '../services/logs.service';
import type { LogFilter } from '../types/logs';

/** The line logged once a file of the log is saved. */
const LOGGED = { op: 'diagnostics.export', message: 'logs exported' } as const;

/** Where an export is. */
export interface LogExport {
  readonly isExporting: boolean;

  /** The name of the last file saved — what the screen says it saved. */
  readonly saved: string | null;

  /** Why the last export was refused — the trail down (`SERVICE_UNAVAILABLE`) above all. */
  readonly error: AppError | null;
  run(): void;
}

/**
 * Exports the view — every line its filter matches, not only the ones on screen — as a file of JSON
 * lines named with its period (plan 18, B-22, S-79, D-07). One at a time: a second press while one
 * is on its way does nothing.
 */
export function useLogExport(filter: LogFilter): LogExport {
  const latest = useRef(filter);
  const file = useFileExport(exportLogs, LOGGED);

  useLayoutEffect(() => {
    latest.current = filter;
  });

  const { run: exportNow } = file;
  const run = useCallback(() => {
    exportNow(latest.current);
  }, [exportNow]);

  return { isExporting: file.exporting, saved: file.saved, error: file.error, run };
}
