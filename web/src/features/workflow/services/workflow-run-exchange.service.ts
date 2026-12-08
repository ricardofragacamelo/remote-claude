import type {
  WorkflowRunImportPreviewPayload,
  WorkflowRunImportResultPayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import type { RunExportFormat } from '../types/workflow';
import { dispositionName } from '@/shared/lib/download';

export { RUN_EXPORT_FORMATS } from '../types/workflow';
export type { RunExportFormat } from '../types/workflow';

/** A file to save: its bytes and its name. */
export interface ExportedRunFile {
  readonly blob: Blob;
  readonly name: string;
}

const FALLBACK: Readonly<Record<RunExportFormat, string>> = {
  yaml: 'run.run.yaml',
  bundle: 'run.zip',
  md: 'run.md',
};

const enc = encodeURIComponent;

/** One run as a file, named as the server named it (B-19, S-110). */
export async function exportRun(runId: string, format: RunExportFormat): Promise<ExportedRunFile> {
  const reply = await api.bytes(`/workflow-runs/${enc(runId)}/export?format=${format}`);
  return {
    blob: reply.blob,
    name: dispositionName(reply.header('content-disposition')) ?? FALLBACK[format],
  };
}

/** Many runs as a `.zip` of packages — one request, refused whole above the ceiling (B-10). */
export async function exportRuns(runIds: readonly string[]): Promise<ExportedRunFile> {
  const reply = await api.bytes('/workflow-runs/export', {
    method: 'POST',
    body: { ids: runIds },
  });
  return {
    blob: reply.blob,
    name: dispositionName(reply.header('content-disposition')) ?? 'workflow-runs.zip',
  };
}

/** How much of an upload left, as the browser tells it. */
export type UploadProgress = (loaded: number, total: number) => void;

async function sendImport<T>(
  file: File,
  preview: boolean,
  onProgress?: UploadProgress,
): Promise<T> {
  const form = new FormData();
  form.append('file', file, file.name);
  const path = `/workflow-runs/import${preview ? '?preview=true' : ''}`;
  return (await api.upload<T>(path, form, onProgress === undefined ? {} : { onProgress })).body;
}

/** What importing [file] would do — nothing written, not even the file (B-14, D-11). */
export function previewRunImport(
  file: File,
  onProgress?: UploadProgress,
): Promise<WorkflowRunImportPreviewPayload> {
  return sendImport(file, true, onProgress);
}

/** [file] imported: the same file sent again, one result per package (B-15, S-111). */
export function confirmRunImport(
  file: File,
  onProgress?: UploadProgress,
): Promise<WorkflowRunImportResultPayload> {
  return sendImport(file, false, onProgress);
}
