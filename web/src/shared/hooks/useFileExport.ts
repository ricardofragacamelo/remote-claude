import { useCallback, useRef, useState } from 'react';

import { logger } from '@/shared/logging/logger';
import { saveFile } from '@/shared/lib/download';
import type { AppError } from '@/shared/api/errors';

/** A file a backend produced, ready to save — named by it. */
export interface ExportedFile {
  readonly blob: Blob;
  readonly name: string;
}

/** Where an export of a file is. */
export interface FileExport<A extends readonly unknown[]> {
  readonly exporting: boolean;
  /** The name of the last file saved — what the screen says it saved. */
  readonly saved: string | null;
  /** Why the last export was refused. */
  readonly error: AppError | null;
  run(...args: A): void;
}

/**
 * Asks a backend for a file and saves it — one at a time: a second press while one is on its way
 * does nothing (the log of plan 18, the trail of plan 14).
 *
 * @param produce what asks for the file
 * @param log the operation and the message of the line logged once it is saved
 */
export function useFileExport<A extends readonly unknown[]>(
  produce: (...args: A) => Promise<ExportedFile>,
  log: { readonly op: string; readonly message: string },
): FileExport<A> {
  const [exporting, setExporting] = useState(false);
  const [saved, setSaved] = useState<string | null>(null);
  const [error, setError] = useState<AppError | null>(null);
  const busy = useRef(false);
  const { op, message } = log;

  const run = useCallback(
    (...args: A) => {
      if (busy.current) {
        return;
      }
      busy.current = true;
      setExporting(true);
      setError(null);
      setSaved(null);

      produce(...args).then(
        (file) => {
          busy.current = false;
          setExporting(false);
          saveFile(file.blob, file.name);
          setSaved(file.name);
          logger.info({ op, file: file.name }, message);
        },
        (refusal: AppError) => {
          busy.current = false;
          setExporting(false);
          setError(refusal);
        },
      );
    },
    [message, op, produce],
  );

  return { exporting, saved, error, run };
}
