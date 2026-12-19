import { useState } from 'react';
import { vi } from 'vitest';
import type { Mock } from 'vitest';
import type { WorkflowActionField } from '@remote-claude/contracts';

import { FieldEditor } from '@/features/workflow-editor/components/fields/FieldEditor';
import type { FieldContext } from '@/features/workflow-editor/components/fields/FieldEditor';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { DEFAULTS, MODELS } from './claude-settings';
import { clientOptions } from '@/features/workflow-editor/lib/scope-options';
import { anEngineList } from './engines';

/** A field of the catalogue, named after one the catalogues of words know (`workflowField.<name>`). */
export function aField(
  name: string,
  type: WorkflowActionField['type'],
  overrides: Partial<WorkflowActionField> = {},
): WorkflowActionField {
  return {
    name,
    type,
    required: false,
    options: [],
    max: null,
    capability: null,
    labelKey: `workflowField.${name}.label`,
    helpKey: `workflowField.${name}.help`,
    children: [],
    item: null,
    entry: null,
    discriminator: null,
    ...overrides,
  };
}

/** The models of the other engine of the specs: one, taking one level. */
export const OTHER_MODELS = [
  {
    value: 'tiny',
    resolvedModel: null,
    displayName: 'Tiny',
    description: 'small',
    supportsEffort: true,
    supportedEffortLevels: ['low'],
  },
];

/** The defaults of `claude`: Sonnet, the user's; high effort, the installation's. */
export const CLAUDE_DEFAULTS = {
  ...DEFAULTS,
  effective: {
    ...DEFAULTS.effective,
    model: { value: 'sonnet', from: 'user' },
    effort: { value: 'high', from: 'installation' },
  },
};

export interface AgentBackendOptions {
  /** The models cannot be read. */
  readonly failModels?: boolean;
  /** Nothing answers: everything stays loading. */
  readonly pending?: boolean;
}

/**
 * The backend the agent of a form reads: `GET /engines`, and the models and defaults of each engine —
 * `claude` with {@link MODELS}, `other` with {@link OTHER_MODELS} and nothing set.
 */
export function anAgentBackend({ failModels = false, pending = false }: AgentBackendOptions = {}) {
  return vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path === '/engines') return Promise.resolve(anEngineList()) as never;
    if (pending) return new Promise(() => undefined) as never;
    const other = path.startsWith('/engines/other/');
    if (path.includes('/models')) {
      return (
        failModels
          ? Promise.reject(new AppError('INTERNAL', 'error.internal', 'trace-1'))
          : Promise.resolve({ models: other ? OTHER_MODELS : MODELS })
      ) as never;
    }
    if (path.includes('/defaults')) {
      return Promise.resolve(other ? DEFAULTS : CLAUDE_DEFAULTS) as never;
    }
    if (path === '/workspaces/open-folders') {
      return Promise.resolve({
        folders: [{ path: '/srv/app', rootLabel: 'srv', state: 'available' }],
      }) as never;
    }
    return Promise.reject(new Error(`unexpected ${path}`)) as never;
  });
}

/** What a form gives its fields: two steps, one engine, the steps before and the inputs. */
export function aFieldContext(overrides: Partial<FieldContext> = {}): FieldContext {
  return {
    completions: clientOptions(['plan'], ['topic']),
    steps: ['plan', 'review'],
    engines: [{ id: 'claude', name: 'Claude' }],
    capabilities: [],
    engineName: 'Claude',
    defaultEngine: 'claude',
    agentName: (engine) => (engine === 'other' ? 'Other Agent' : 'Claude'),
    inheritedAt: () => null,
    schedule: null,
    issuesAt: () => [],
    ...overrides,
  };
}

export interface FieldHarnessProps {
  readonly field: WorkflowActionField;
  readonly initial?: unknown;
  readonly context?: FieldContext;
  readonly siblings?: Readonly<Record<string, unknown>>;
  readonly nested?: boolean;
  readonly bare?: boolean;
  readonly onChange: Mock;
}

/** One field kept as a form keeps it: each change becomes the value it is drawn with next. */
export function FieldHarness({
  field,
  initial,
  context = aFieldContext(),
  siblings,
  nested,
  bare,
  onChange,
}: FieldHarnessProps): React.JSX.Element {
  const [value, setValue] = useState<unknown>(initial);
  return (
    <FieldEditor
      field={field}
      value={value}
      path={field.name}
      context={context}
      {...(siblings === undefined ? {} : { siblings })}
      {...(nested === undefined ? {} : { nested })}
      {...(bare === undefined ? {} : { bare })}
      onChange={(next) => {
        onChange(next);
        setValue(next);
      }}
    />
  );
}

/** A spy for what a field writes. */
export const changes = (): Mock => vi.fn();
