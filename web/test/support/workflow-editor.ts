import { vi } from 'vitest';
import type {
  WorkflowAction,
  WorkflowDetailPayload,
  WorkflowGraph,
  WorkflowPattern,
  WorkflowValidationPayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { aDetail, aVersion } from './workflow-definitions';
import { reviewGraph } from './workflow-graph';

/** A text of a workflow the editor opens — a comment of the person's on top. */
export const EDITED_TEXT = [
  '# written by hand',
  'format: remote-claude/workflow@1',
  'name: review',
  'trigger: { on: manual }',
  'steps:',
  '  review:',
  '    action: session.start',
  '    workspace: /srv/app',
  '    prompt: Review it',
  '    permissions: ask-human',
  '',
].join('\n');

/** An action of the catalogue, with one field of each kind the tests read. */
export function anAction(action: string, overrides: Partial<WorkflowAction> = {}): WorkflowAction {
  const key = action.replace(/\.([a-z])/g, (_, letter: string) => letter.toUpperCase());
  return {
    action,
    node: 'session',
    container: false,
    available: true,
    plan: null,
    capability: null,
    labelKey: `workflowAction.${key}.label`,
    helpKey: `workflowAction.${key}.help`,
    starter: '',
    fields: [
      {
        name: 'prompt',
        type: 'template',
        required: true,
        options: [],
        max: null,
        capability: null,
        labelKey: 'workflowField.prompt.label',
        helpKey: 'workflowField.prompt.help',
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
    ],
    ...overrides,
  };
}

/** The workflow `wf-1` as the editor reads it: its text and the graph of it. */
export function anEditedWorkflow(
  graph: WorkflowGraph | null = reviewGraph(),
  overrides: Partial<WorkflowDetailPayload> = {},
): WorkflowDetailPayload {
  return aDetail('wf-1', { ...aVersion(3, EDITED_TEXT), graph }, { name: 'review', ...overrides });
}

/** What the fake backend of the editor holds. */
export interface EditorBackendState {
  readonly details?: Readonly<Record<string, WorkflowDetailPayload>>;
  readonly actions?: readonly WorkflowAction[];
  /** The ready-made patterns of the palette (plan 40) — none by default. */
  readonly patterns?: readonly WorkflowPattern[];
  /** What `POST /workflows/validate` answers for a text — a valid one with no graph by default. */
  readonly validate?: (
    yaml: string,
    signal: AbortSignal | undefined,
  ) => Promise<WorkflowValidationPayload>;
}

/** An answer of the validation: valid, with [graph]. */
export function aValidation(
  graph: WorkflowGraph | null,
  overrides: Partial<WorkflowValidationPayload> = {},
): WorkflowValidationPayload {
  return {
    valid: true,
    errors: [],
    warnings: [],
    outline: null,
    graph,
    ...overrides,
  };
}

/** One call the editor made. */
export interface EditorCall {
  readonly verb: 'get' | 'post' | 'put';
  readonly path: string;
  readonly body: unknown;
}

function notFound(): Promise<never> {
  return Promise.reject(new AppError('WORKFLOW_NOT_FOUND', 'workflow.error.notFound', 'trace-1'));
}

/** Answers a call the test decides — `undefined` leaves it to the default of the fake. */
export type EditorAnswer = (
  verb: 'get' | 'post' | 'put',
  path: string,
  body: unknown,
) => Promise<unknown> | undefined;

/**
 * The backend of the editor in memory (plan 36): the workflow, the catalogue of actions, the
 * validation — every call recorded, in order; [answer] decides any call first.
 */
export function anEditorBackend(
  state: EditorBackendState & { readonly answer?: EditorAnswer } = {},
) {
  const calls: EditorCall[] = [];
  const details = state.details ?? { 'wf-1': anEditedWorkflow() };
  const actions = state.actions ?? [
    anAction('session.start'),
    anAction('notify', { node: 'notify' }),
  ];
  const decided = (verb: 'get' | 'post' | 'put', path: string, body: unknown) => {
    calls.push({ verb, path, body });
    return state.answer?.(verb, path, body);
  };

  vi.spyOn(api, 'get').mockImplementation((path: string) => {
    const answered = decided('get', path, undefined);
    if (answered !== undefined) {
      return answered as never;
    }
    if (path === '/workflow-actions') {
      return Promise.resolve({ actions }) as never;
    }
    if (path === '/workflow-patterns') {
      return Promise.resolve({ patterns: state.patterns ?? [] }) as never;
    }
    const [, id = ''] = /^\/workflows\/([^/]+)$/.exec(path) ?? [];
    const found = details[decodeURIComponent(id)];
    return (found === undefined ? notFound() : Promise.resolve(found)) as never;
  });

  vi.spyOn(api, 'post').mockImplementation(
    (path: string, body: unknown, options?: { signal?: AbortSignal }) => {
      const answered = decided('post', path, body);
      if (answered !== undefined) {
        return answered as never;
      }
      if (path === '/workflows/validate') {
        const yaml = (body as { yaml: string }).yaml;
        return (state.validate?.(yaml, options?.signal) ??
          Promise.resolve(aValidation(null))) as never;
      }
      return notFound() as never;
    },
  );

  vi.spyOn(api, 'put').mockImplementation((path: string, body: unknown) => {
    const answered = decided('put', path, body);
    return (answered ?? notFound()) as never;
  });

  return { calls };
}
