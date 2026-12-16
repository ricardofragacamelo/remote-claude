import type {
  WorkflowDetailPayload,
  WorkflowExportedPayload,
  WorkflowImportPreviewPayload,
  WorkflowImportResultPayload,
  WorkflowListPayload,
  WorkflowPausePayload,
  WorkflowRun,
  WorkflowRunControlPayload,
  WorkflowRunDiffPayload,
  WorkflowRunLogPayload,
  WorkflowRunPagePayload,
  WorkflowRunStartedPayload,
  WorkflowVersion,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import type {
  GuidanceTarget,
  ImportSource,
  ImportTargets,
  ItemControl,
  RemedyRequest,
  RunControl,
  RunFilters,
} from '../types/workflow';

export type {
  GuidanceTarget,
  ImportSource,
  ImportTargets,
  ItemControl,
  RemedyRequest,
  RunControl,
  RunFilters,
} from '../types/workflow';

const enc = encodeURIComponent;

export function fetchWorkflows(): Promise<WorkflowListPayload> {
  return api.get('/workflows');
}

/** A new workflow, version 1, inactive — "New workflow" (plan 36, D-50). */
export function createWorkflow(yaml: string): Promise<WorkflowDetailPayload> {
  return api.post('/workflows', { yaml });
}

export function fetchWorkflow(id: string): Promise<WorkflowDetailPayload> {
  return api.get(`/workflows/${enc(id)}`);
}

export function fetchVersion(id: string, version: number): Promise<WorkflowVersion> {
  return api.get(`/workflows/${enc(id)}/versions/${String(version)}`);
}

export function activateWorkflow(
  id: string,
  version: number,
  contentHash: string,
): Promise<WorkflowDetailPayload> {
  return api.post(`/workflows/${enc(id)}/activation`, { version, contentHash });
}

export function deactivateWorkflow(id: string): Promise<void> {
  return api.delete(`/workflows/${enc(id)}/activation`);
}

/** Gone from the list for good; its runs stay readable (plan 32, S-52, D-85). */
export function deleteWorkflow(id: string): Promise<void> {
  return api.delete(`/workflows/${enc(id)}`);
}

export function setWorkflowsPaused(paused: boolean): Promise<WorkflowPausePayload> {
  return api.put('/workflows/pause', { paused });
}

export function startWorkflowRun(
  id: string,
  inputs: Readonly<Record<string, unknown>>,
): Promise<WorkflowRunStartedPayload> {
  return api.post(`/workflows/${enc(id)}/runs`, { inputs });
}

/** The body of an import in JSON — a pasted text or a file of a folder. */
function importBody(
  source: Exclude<ImportSource, { kind: 'upload' }>,
  targets: ImportTargets,
): Readonly<Record<string, unknown>> {
  return source.kind === 'text'
    ? {
        yaml: source.yaml,
        ...(source.fileName === null ? {} : { fileName: source.fileName }),
        targets,
      }
    : { workspace: source.workspace, path: source.path, targets };
}

async function importRequest<T>(
  source: ImportSource,
  targets: ImportTargets,
  preview: boolean,
): Promise<T> {
  const path = `/workflows/import${preview ? '?preview=true' : ''}`;
  if (source.kind !== 'upload') {
    return api.post<T>(path, importBody(source, targets));
  }
  const form = new FormData();
  form.append('targets', JSON.stringify(targets));
  form.append('file', source.file, source.file.name);
  return (await api.upload<T>(path, form)).body;
}

export function previewImport(source: ImportSource): Promise<WorkflowImportPreviewPayload> {
  return importRequest(source, {}, true);
}

export function importWorkflows(
  source: ImportSource,
  targets: ImportTargets,
): Promise<WorkflowImportResultPayload> {
  return importRequest(source, targets, false);
}

/** A version as its file — the bytes and the name the server gave it. */
export async function exportWorkflow(id: string): Promise<{ blob: Blob; fileName: string }> {
  const reply = await api.bytes(`/workflows/${enc(id)}/export`);
  return {
    blob: reply.blob,
    fileName: fileNameOf(reply.header('content-disposition'), 'workflow.yaml'),
  };
}

export async function exportWorkflows(ids: readonly string[]): Promise<Blob> {
  return (await api.bytes('/workflows/export', { method: 'POST', body: { ids } })).blob;
}

export function exportWorkflowTo(
  id: string,
  target: { readonly workspace: string; readonly path: string; readonly ifMatch: string | null },
): Promise<WorkflowExportedPayload> {
  return api.post(`/workflows/${enc(id)}/export-to`, {
    workspace: target.workspace,
    path: target.path,
    ...(target.ifMatch === null ? {} : { ifMatch: target.ifMatch }),
  });
}

export function fetchRuns(
  filters: RunFilters,
  cursor: string | null,
): Promise<WorkflowRunPagePayload> {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...filters, cursor })) {
    if (typeof value === 'string' && value !== '') {
      query.set(key, value);
    }
  }
  const text = query.toString();
  return api.get(`/workflow-runs${text === '' ? '' : `?${text}`}`);
}

export function fetchRun(id: string): Promise<WorkflowRun> {
  return api.get(`/workflow-runs/${enc(id)}`);
}

export async function fetchRunText(id: string): Promise<string> {
  return (await api.bytes(`/workflow-runs/${enc(id)}/text`)).blob.text();
}

export function controlRun(id: string, control: RunControl): Promise<WorkflowRunControlPayload> {
  return api.post(`/workflow-runs/${enc(id)}/${control}`, {});
}

/** Guidance for the session in course, or kept for the next batch (plan 34, B-17). */
export function guideRun(
  id: string,
  text: string,
  target: GuidanceTarget = 'current',
): Promise<WorkflowRunControlPayload> {
  return api.post(`/workflow-runs/${enc(id)}/guidance`, { text, target });
}

/** A remediation of an open error — with what the chained ones take besides (plan 34, B-16). */
export function remedyRun(id: string, remedy: RemedyRequest): Promise<WorkflowRunControlPayload> {
  return api.post(`/workflow-runs/${enc(id)}/remediations`, remedy);
}

/** A control of one batch (plan 34, B-17) — `retry` with its commit reverted, when asked. */
export function controlItem(
  id: string,
  index: number,
  control: ItemControl,
  revertCommit = false,
): Promise<WorkflowRunControlPayload> {
  return api.post(
    `/workflow-runs/${enc(id)}/items/${String(index)}/${control}`,
    revertCommit ? { revertCommit: true } : {},
  );
}

/** A log the run kept — the output of a verification (plan 34, B-32). */
export function fetchRunLog(id: string, name: string): Promise<WorkflowRunLogPayload> {
  return api.get(`/workflow-runs/${enc(id)}/logs/${enc(name)}`);
}

/** The diff of one batch, or — with `null` — of the whole branch of the run (plan 34, B-31). */
export function fetchRunDiff(id: string, item: number | null): Promise<WorkflowRunDiffPayload> {
  return api.get(`/workflow-runs/${enc(id)}/diff${item === null ? '' : `?item=${String(item)}`}`);
}

/** The name `Content-Disposition` gives a file, or [fallback]. */
export function fileNameOf(header: string | null, fallback: string): string {
  const encoded = /filename\*=UTF-8''([^;]+)/i.exec(header ?? '')?.[1];
  if (encoded !== undefined) {
    return decodeURIComponent(encoded);
  }
  return /filename="([^"]+)"/i.exec(header ?? '')?.[1] ?? fallback;
}
