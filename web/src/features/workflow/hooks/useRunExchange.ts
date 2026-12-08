import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import { useState } from 'react';
import type {
  WorkflowRunImportPreviewPayload,
  WorkflowRunImportResultPayload,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { useFileExport } from '@/shared/hooks/useFileExport';
import type { FileExport } from '@/shared/hooks/useFileExport';
import { workflowKeys } from '../lib/workflow-keys';
import {
  confirmRunImport,
  exportRun,
  exportRuns,
  previewRunImport,
} from '../services/workflow-run-exchange.service';
import type { RunExportFormat } from '../types/workflow';

/** Exporting one run, and saving it — one at a time (plan 33, B-19, B-20). */
export function useRunExport(): FileExport<[runId: string, format: RunExportFormat]> {
  return useFileExport(exportRun, { op: 'workflow.runExport', message: 'run exported' });
}

/** Exporting the runs selected, as one `.zip`, and saving it. */
export function useRunsExport(): FileExport<[runIds: readonly string[]]> {
  return useFileExport(exportRuns, { op: 'workflow.runsExport', message: 'runs exported' });
}

/** The import of runs: a preview that writes nothing, then the same file again (B-19, B-21). */
export interface RunImport {
  readonly preview: UseMutationResult<WorkflowRunImportPreviewPayload, AppError, File>;
  readonly confirm: UseMutationResult<WorkflowRunImportResultPayload, AppError, File>;
  /** The part of the upload that left, from 0 to 1 — `null` when nothing is being sent. */
  readonly progress: number | null;
}

export function useRunImport(): RunImport {
  const client = useQueryClient();
  const [progress, setProgress] = useState<number | null>(null);
  const tell = (loaded: number, total: number): void => {
    setProgress(total === 0 ? 1 : loaded / total);
  };
  const done = (): void => {
    setProgress(null);
  };
  return {
    preview: useMutation({
      mutationFn: (file: File) => previewRunImport(file, tell),
      onSettled: done,
    }),
    confirm: useMutation({
      mutationFn: (file: File) => confirmRunImport(file, tell),
      onSettled: done,
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: workflowKeys.runs() });
      },
    }),
    progress,
  };
}
