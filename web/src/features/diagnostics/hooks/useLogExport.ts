import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { saveFile } from '@/shared/lib/download';
import { exportLogs } from '../services/logs.service';
import type { LogFilter } from '../types/logs';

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
  const [isExporting, setExporting] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const busy = useRef(false);
  const latest = useRef(filter);

  useLayoutEffect(() => {
    latest.current = filter;
  });

  const run = useCallback(() => {
    if (busy.current) {
      return;
    }

    busy.current = true;
    setExporting(true);
    setError(null);
    setSaved(null);

    exportLogs(latest.current).then(
      (file) => {
        busy.current = false;
        setExporting(false);
        saveFile(file.blob, file.name);
        setSaved(file.name);
        logger.info({ op: 'diagnostics.export', file: file.name }, 'logs exported');
      },
      (refusal: AppError) => {
        busy.current = false;
        setExporting(false);
        setError(refusal);
      },
    );
  }, []);

  return { isExporting, saved, error, run };
}
