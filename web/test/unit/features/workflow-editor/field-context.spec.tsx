import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import type { WorkflowIssue } from '@remote-claude/contracts';

import { useFieldContext } from '@/features/workflow-editor/hooks/useFieldContext';
import type { FieldContextSource } from '@/features/workflow-editor/hooks/useFieldContext';
import { api } from '@/shared/api/api';
import { DEFAULTS, MODELS } from '../../../support/claude-settings';
import { OTHER_ENGINE, OTHER_ENGINE_NAME, anEngineList } from '../../../support/engines';
import { providers, translator } from '../../../support/render';

const t = translator('en');

const issue = (path: string): WorkflowIssue => ({
  path,
  line: 1,
  column: 1,
  messageKey: 'workflow.error.invalidType',
  params: {},
});

const SOURCE: FieldContextSource = {
  step: 'review',
  before: ['plan'],
  inputs: ['topic'],
  steps: ['plan', 'review'],
  capabilities: ['structuredOutput'],
  engine: null,
  errors: [issue('steps.review.limits'), issue('steps.review.limits.timeout'), issue('name')],
};

function backend(engines: unknown = anEngineList()) {
  return vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path === '/engines') return Promise.resolve(engines);
    if (path.endsWith('/models')) return Promise.resolve({ models: MODELS });
    if (path.endsWith('/defaults')) return Promise.resolve(DEFAULTS);
    return Promise.reject(new Error(`unexpected ${path}`));
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('what the fields of a form need of the screen — plan 42, useFieldContext', () => {
  it('completes with the steps before and the inputs, and lists the steps and the engines', async () => {
    backend();
    const { result } = renderHook(() => useFieldContext(SOURCE), { wrapper: providers() });
    // Until the backend's scope comes, the steps before and the inputs (plan 42, D-16).
    expect(result.current.completions.map((option) => option.value)).toEqual([
      '{{ inputs.topic }}',
      '{{ steps.plan.output }}',
    ]);
    expect(result.current.steps).toEqual(['plan', 'review']);
    expect(result.current.capabilities).toEqual(['structuredOutput']);
    await waitFor(() => {
      expect(result.current.engines).toEqual([
        { id: 'claude', name: 'Claude' },
        { id: OTHER_ENGINE, name: OTHER_ENGINE_NAME },
      ]);
    });
    expect(result.current.ask).toBeUndefined();
  });

  it("takes the installation's engine when neither the step nor the workflow names one", async () => {
    backend();
    const { result } = renderHook(() => useFieldContext(SOURCE), { wrapper: providers() });
    expect(result.current.engineName).toBeNull();
    expect(result.current.defaultEngine).toBeNull();
    await waitFor(() => {
      expect(result.current.engineName).toBe('Claude');
    });
    expect(result.current.defaultEngine).toBe('claude');
    expect(result.current.agentName(null)).toBe('Claude');
    expect(result.current.agentName(OTHER_ENGINE)).toBe(OTHER_ENGINE_NAME);
  });

  it("names the step's engine first, then the workflow's", async () => {
    backend();
    const workflow = { engine: OTHER_ENGINE, model: 'tiny', effort: 'low' };
    const { result } = renderHook(() => useFieldContext({ ...SOURCE, workflow }), {
      wrapper: providers(),
    });
    await waitFor(() => {
      expect(result.current.engineName).toBe(OTHER_ENGINE_NAME);
    });
    const own = renderHook(() => useFieldContext({ ...SOURCE, engine: 'claude', workflow }), {
      wrapper: providers(),
    });
    await waitFor(() => {
      expect(own.result.current.engineName).toBe('Claude');
    });
  });

  it("gives every field the workflow's agent — a step's — and nothing without a workflow", () => {
    backend();
    const workflow = { engine: 'claude', model: 'sonnet', effort: 'high' };
    const { result } = renderHook(() => useFieldContext({ ...SOURCE, workflow, inherits: 'all' }), {
      wrapper: providers(),
    });
    expect(result.current.inheritedAt('model')).toEqual(workflow);
    expect(result.current.inheritedAt('responder.model')).toEqual(workflow);
    const plain = renderHook(() => useFieldContext({ ...SOURCE, workflow }), {
      wrapper: providers(),
    });
    expect(plain.result.current.inheritedAt('model')).toEqual(workflow);
    const none = renderHook(() => useFieldContext(SOURCE), { wrapper: providers() });
    expect(none.result.current.inheritedAt('model')).toBeNull();
  });

  it("never gives the top's own fields the workflow's agent, only what is nested in them", () => {
    backend();
    const workflow = { engine: 'claude', model: 'sonnet', effort: 'high' };
    const { result } = renderHook(
      () => useFieldContext({ ...SOURCE, step: null, workflow, inherits: 'nested' }),
      { wrapper: providers() },
    );
    expect(result.current.inheritedAt('model')).toBeNull();
    expect(result.current.inheritedAt('effort')).toBeNull();
    expect(result.current.inheritedAt('responders.architect.model')).toEqual(workflow);
  });

  it('gives the problems of a field, and of what is inside it when it is edited as text', () => {
    backend();
    const { result } = renderHook(() => useFieldContext(SOURCE), { wrapper: providers() });
    const said = t('workflow.error.invalidType', {});
    expect(result.current.issuesAt('limits', false)).toEqual([said]);
    expect(result.current.issuesAt('limits', true)).toEqual([said, said]);
    expect(result.current.issuesAt('name', true)).toEqual([]);
  });

  it('asks the assistant about a field when the screen has one', () => {
    backend();
    const onAsk = vi.fn();
    const { result } = renderHook(() => useFieldContext({ ...SOURCE, onAsk }), {
      wrapper: providers(),
    });
    result.current.ask?.('prompt', 'Prompt');
    expect(onAsk).toHaveBeenCalledWith('prompt', 'Prompt');
  });

  it('lists no engine while the installation has none to say', async () => {
    const get = backend({ defaultEngine: '', engines: 'none' });
    const { result } = renderHook(() => useFieldContext(SOURCE), { wrapper: providers() });
    await waitFor(() => {
      expect(result.current.defaultEngine).toBe(null);
    });
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith('/engines');
    });
    expect(result.current.engines).toEqual([]);
  });
});
