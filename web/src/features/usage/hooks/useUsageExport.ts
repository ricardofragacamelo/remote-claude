import { useCallback, useLayoutEffect, useRef, useState } from 'react';

import type { AppError } from '@/shared/api/errors';
import { saveFile } from '@/shared/lib/download';
import { logger } from '@/shared/logging/logger';
import { exportUsage } from '../services/usage.service';
import type { UsageExportLevel, UsageQuery } from '../types/usage';

/** Where an export is. */
export interface UsageExport {
  /** The level on its way, or `null` with none — the screen stays usable meanwhile. */
  readonly exporting: UsageExportLevel | null;

  /** The name of the last file saved. */
  readonly saved: string | null;

  /** Why the last export was refused — `USAGE_EXPORT_TOO_LARGE` above all (S-79). */
  readonly error: AppError | null;

  /** Whether there is anything to export — not while the period is invalid. */
  readonly available: boolean;
  run(level: UsageExportLevel): void;
  dismiss(): void;
}

/**
 * Exports the current filters as CSV, by turn or by day (plan 16, B-20, S-79), named by the backend
 * — the filters of the moment the button was pressed. One at a time: a second press while one is on
 * its way does nothing.
 */
export function useUsageExport(query: UsageQuery | null): UsageExport {
  const [exporting, setExporting] = useState<UsageExportLevel | null>(null);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const busy = useRef(false);
  const latest = useRef(query);

  useLayoutEffect(() => {
    latest.current = query;
  });

  const run = useCallback((level: UsageExportLevel) => {
    const current = latest.current;

    if (busy.current || current === null) {
      return;
    }

    busy.current = true;
    setExporting(level);
    setError(null);
    setSaved(null);

    exportUsage(current, level).then(
      (file) => {
        busy.current = false;
        setExporting(null);
        saveFile(file.blob, file.name);
        setSaved(file.name);
        logger.info({ op: 'usage.export', level, file: file.name }, 'usage exported');
      },
      (refusal: AppError) => {
        busy.current = false;
        setExporting(null);
        setError(refusal);
      },
    );
  }, []);

  const dismiss = useCallback(() => {
    setError(null);
    setSaved(null);
  }, []);

  return { exporting, saved, error, available: query !== null, run, dismiss };
}
