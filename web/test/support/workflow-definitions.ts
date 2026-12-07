import { vi } from 'vitest';
import type {
  WorkflowCheck,
  WorkflowDetailPayload,
  WorkflowImportPreviewPayload,
  WorkflowImportPreviewPayloadFilesItem,
  WorkflowIssue,
  WorkflowOutlineInputsItem,
  WorkflowRunSummary,
  WorkflowSummary,
  WorkflowVersion,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';

/**
 * The workflows of the user as the contract carries them, and a backend in memory that answers their
 * routes — for the integration specs of the workflow screen and its dialogs (plan 32, F7).
 */

const AT = '2026-12-01T10:00:00.000Z';

/** The folder every fake answers among the open ones — what a folder picker offers. */
export const FOLDER = '/srv/app';

/** A text whose every line worth a look is one of each kind (S-189). */
export const SENSITIVE_TEXT = [
  'name: review',
  'on: manual',
  'steps:',
  '  - name: review',
  '    action: session.start',
  '    workspace: /srv/app',
  '    engine: other',
  '    permissions: auto',
  '    allow:',
  '      - kind: read',
  '  - name: tell',
  '    action: notify',
].join('\n');

/** A text nothing in which hands anything out. */
export const PLAIN_TEXT = ['name: plain', 'on: manual', 'steps:', '  - name: wait'].join('\n');

/** One workflow of the list. */
export function aSummary(id: string, overrides: Partial<WorkflowSummary> = {}): WorkflowSummary {
  return {
    id,
    name: id,
    trigger: 'manual',
    latestVersion: 1,
    activeVersion: 1,
    valid: true,
    activeValid: true,
    lastRun: null,
    updatedAt: AT,
    ...overrides,
  };
}

/** One problem a check found. */
export function anIssue(overrides: Partial<WorkflowIssue> = {}): WorkflowIssue {
  return {
    path: 'steps',
    line: 3,
    column: 1,
    messageKey: 'workflow.error.notActive',
    params: {},
    ...overrides,
  };
}

/** What a check found — valid, with no outline, unless said otherwise. */
export function aCheck(overrides: Partial<WorkflowCheck> = {}): WorkflowCheck {
  return { valid: true, errors: [], warnings: [], outline: null, ...overrides };
}

/** One version, with its text. */
export function aVersion(
  number: number,
  source: string,
  check: Partial<WorkflowCheck> = {},
): WorkflowVersion {
  return {
    head: {
      number,
      contentHash: `sha256:v${String(number)}`,
      valid: check.valid ?? true,
      origin: 'editor',
      importedFileName: null,
      createdAt: AT,
      createdBy: 'user-1',
    },
    source,
    format: 'remote-claude/workflow@1',
    check: aCheck(check),
  };
}

/** One workflow, whole: its latest version, and the active one when [active] says which. */
export function aDetail(
  id: string,
  latest: WorkflowVersion,
  overrides: Partial<WorkflowDetailPayload> = {},
): WorkflowDetailPayload {
  return {
    id,
    name: id,
    latest,
    active: null,
    lastActivation: null,
    outline: latest.check.outline,
    ...overrides,
  };
}

/** What `active` says of a version turned on. */
export function anActivation(version: number): NonNullable<WorkflowDetailPayload['active']> {
  return {
    version,
    contentHash: `sha256:v${String(version)}`,
    activatedAt: AT,
    activatedBy: 'user-1',
  };
}

/** One input of the form of a manual run. */
export function anInput(
  name: string,
  type: WorkflowOutlineInputsItem['type'],
  overrides: Partial<WorkflowOutlineInputsItem> = {},
): WorkflowOutlineInputsItem {
  return {
    name,
    type,
    label: name,
    defaultValue: null,
    options: [],
    mandatory: false,
    example: null,
    ...overrides,
  };
}

/** One file of an import preview. */
export function aPreviewFile(
  fileName: string,
  overrides: Partial<WorkflowImportPreviewPayloadFilesItem> = {},
): WorkflowImportPreviewPayloadFilesItem {
  return {
    fileName,
    name: 'review',
    check: aCheck(),
    suggested: null,
    sameAsLatest: false,
    ...overrides,
  };
}

/** A run of the list with only what the count of the switch reads (S-193). */
export function aRunWith(id: string, status: string): WorkflowRunSummary {
  return { id, status, workflowId: 'wf-1', startedAt: AT } as unknown as WorkflowRunSummary;
}

/** A refusal of the backend, as the client hands it over. */
export function aRefusal(
  code: string,
  messageKey: string,
  params: Record<string, unknown> = {},
  details: readonly { field: string; rule: string }[] = [],
): AppError {
  return new AppError(code, messageKey, 'trace-1', params, details);
}

/** A promise that never settles — a call still in flight. */
export function inFlight(): () => Promise<never> {
  return () => new Promise<never>(() => undefined);
}

type Verb = 'get' | 'post' | 'put' | 'delete' | 'upload' | 'bytes';

/** One call the screen made. */
export interface WorkflowCall {
  readonly verb: Verb;
  readonly path: string;
  readonly body: unknown;
}

export interface WorkflowsState {
  items?: readonly WorkflowSummary[];
  paused?: boolean;
  held?: number;
  details?: Readonly<Record<string, WorkflowDetailPayload>>;
  /** By `<id>@<number>`. */
  versions?: Readonly<Record<string, WorkflowVersion>>;
  runs?: readonly WorkflowRunSummary[];
  preview?: WorkflowImportPreviewPayload;
}

export interface WorkflowsBackend {
  readonly calls: WorkflowCall[];
  /** Every body sent to [path] by [verb]. */
  bodies(verb: Verb, path: string): unknown[];
  /** [path] by [verb] answered by [reply] from now on. */
  answer(verb: Verb, path: string, reply: () => Promise<unknown>): void;
}

const notFound = (): Promise<never> =>
  Promise.reject(aRefusal('WORKFLOW_NOT_FOUND', 'workflow.error.notFound'));

/**
 * The routes of the workflows and of the folders, in memory: the switch remembers what it was set
 * to; anything a test answers by [WorkflowsBackend.answer] wins over the defaults.
 */
export function aWorkflowsBackend(state: WorkflowsState = {}): WorkflowsBackend {
  const calls: WorkflowCall[] = [];
  const overrides = new Map<string, () => Promise<unknown>>();
  let paused = state.paused ?? false;
  const held = state.held ?? 0;

  const items = state.items ?? [];
  const runs = state.runs ?? [];
  const known = (found: unknown): Promise<unknown> =>
    found === undefined ? notFound() : Promise.resolve(found);

  const gets = (path: string): Promise<unknown> => {
    const fixed: Record<string, unknown> = {
      '/workflows': { items, paused, held },
      '/workflow-runs': { items: runs, nextCursor: null },
      '/workspaces/open-folders': {
        folders: [{ path: FOLDER, rootLabel: 'srv', state: 'available' }],
      },
      '/workspaces/recent': { folders: [] },
    };
    if (path in fixed) {
      return Promise.resolve(fixed[path]);
    }
    const [, id = '', version] = /^\/workflows\/([^/]+)(?:\/versions\/(\d+))?$/.exec(path) ?? [];
    return known(
      version === undefined
        ? state.details?.[decodeURIComponent(id)]
        : state.versions?.[`${id}@${version}`],
    );
  };

  const writes = (path: string, body: unknown): Promise<unknown> => {
    if (path === '/workflows/pause') {
      paused = (body as { paused: boolean }).paused;
      return Promise.resolve({ paused, held });
    }
    if (path.startsWith('/workflows/import')) {
      return Promise.resolve(
        path.endsWith('preview=true') ? (state.preview ?? { files: [] }) : { imported: [] },
      );
    }
    if (path.endsWith('/runs')) {
      return Promise.resolve({ runId: 'run-9', held: false });
    }
    if (path.endsWith('/export-to')) {
      return Promise.resolve({ path: (body as { path: string }).path, etag: 'etag-2' });
    }
    const id = decodeURIComponent(path.split('/')[2] ?? '');
    return Promise.resolve(state.details?.[id]);
  };

  const bytes = (path: string): Promise<unknown> => {
    const zip = path === '/workflows/export';
    return Promise.resolve({
      status: 200,
      blob: new Blob([zip ? 'zip' : 'name: review'], {
        type: zip ? 'application/zip' : 'text/yaml',
      }),
      header: (name: string) =>
        name === 'content-disposition' && !zip ? 'attachment; filename="review.yaml"' : null,
    });
  };

  const handle = (verb: Verb, path: string, body: unknown): Promise<unknown> => {
    calls.push({ verb, path, body });
    const override = overrides.get(`${verb} ${path}`);
    if (override !== undefined) {
      return override();
    }
    switch (verb) {
      case 'get':
        return gets(path);
      case 'bytes':
        return bytes(path);
      case 'upload':
        return writes(path, body).then((reply) => ({ status: 200, body: reply }));
      default:
        return writes(path, body);
    }
  };

  vi.spyOn(api, 'get').mockImplementation(((path: string) =>
    handle('get', path, undefined)) as never);
  vi.spyOn(api, 'post').mockImplementation(((path: string, body: unknown) =>
    handle('post', path, body)) as never);
  vi.spyOn(api, 'put').mockImplementation(((path: string, body: unknown) =>
    handle('put', path, body)) as never);
  vi.spyOn(api, 'delete').mockImplementation(((path: string) =>
    handle('delete', path, undefined)) as never);
  vi.spyOn(api, 'upload').mockImplementation(((path: string, form: FormData) =>
    handle('upload', path, form)) as never);
  vi.spyOn(api, 'bytes').mockImplementation(((path: string, options?: { body?: unknown }) =>
    handle('bytes', path, options?.body)) as never);

  return {
    calls,
    bodies: (verb, path) =>
      calls.filter((call) => call.verb === verb && call.path === path).map((call) => call.body),
    answer: (verb, path, reply) => {
      overrides.set(`${verb} ${path}`, reply);
    },
  };
}
