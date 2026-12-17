import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import type { TFunction } from 'i18next';

import { createPlainEngine } from '@/features/editor/lib/plain-engine';
import type { CodeEditorEngine } from '@/features/editor';
import { useWorkflowText } from '@/features/workflow-editor/hooks/useWorkflowText';
import {
  WORKFLOW_MODEL_MATCH,
  catalogSchema,
  workflowModelPath,
} from '@/features/workflow-editor/lib/catalog-schema';
import { holds, linesOf, nodeAtLine, nodeOfIssue } from '@/features/workflow-editor/lib/selection';
import {
  forgetWorkflowModels,
  openedVersion,
  workflowModel,
} from '@/features/workflow-editor/lib/workflow-models';
import { logger } from '@/shared/logging/logger';
import { providers, translator } from '../../../support/render';
import { anAction } from '../../../support/workflow-editor';
import { aGraph, aNode } from '../../../support/workflow-graph';

const t = translator('en') as unknown as TFunction;

afterEach(() => {
  forgetWorkflowModels();
  vi.restoreAllMocks();
});

describe('the schema the completion reads — plan 36, B-14', () => {
  it('completes the actions of the catalogue, with each field as the form would draw it — S-68, S-69', () => {
    const action = anAction('session.start', {
      fields: [
        ...anAction('x').fields,
        {
          name: 'waitFor',
          type: 'enum',
          required: false,
          options: ['turn'],
          max: null,
          capability: null,
          labelKey: 'workflowField.waitFor.label',
          helpKey: 'workflowField.waitFor.help',
          children: [],
          item: null,
          entry: null,
          discriminator: null,
        },
        {
          name: 'maxVisits',
          type: 'number',
          required: false,
          options: [],
          max: 10,
          capability: null,
          labelKey: 'workflowField.maxVisits.label',
          helpKey: 'workflowField.maxVisits.help',
          children: [],
          item: null,
          entry: null,
          discriminator: null,
        },
        {
          name: 'timeout',
          type: 'number',
          required: false,
          options: [],
          max: null,
          capability: null,
          labelKey: 'workflowField.timeout.label',
          helpKey: 'workflowField.timeout.help',
          children: [],
          item: null,
          entry: null,
          discriminator: null,
        },
        {
          name: 'closeAfter',
          type: 'boolean',
          required: false,
          options: [],
          max: null,
          capability: null,
          labelKey: 'workflowField.closeAfter.label',
          helpKey: 'workflowField.closeAfter.help',
          children: [],
          item: null,
          entry: null,
          discriminator: null,
        },
        {
          name: 'allow',
          type: 'list',
          required: false,
          options: [],
          max: 50,
          capability: null,
          labelKey: 'workflowField.allow.label',
          helpKey: 'workflowField.allow.help',
          children: [],
          item: null,
          entry: null,
          discriminator: null,
        },
        {
          name: 'remediations',
          type: 'list',
          required: false,
          options: [],
          max: null,
          capability: null,
          labelKey: 'workflowField.remediations.label',
          helpKey: 'workflowField.remediations.help',
          children: [],
          item: null,
          entry: null,
          discriminator: null,
        },
        {
          name: 'steps',
          type: 'steps',
          required: false,
          options: [],
          max: null,
          capability: null,
          labelKey: 'workflowField.steps.label',
          helpKey: 'workflowField.steps.help',
          children: [],
          item: null,
          entry: null,
          discriminator: null,
        },
      ],
    });
    const schema = catalogSchema([action], t) as {
      definitions: {
        steps: {
          additionalProperties: {
            properties: { action: { enum: string[] } };
            oneOf: { properties: Record<string, Record<string, unknown>>; required: string[] }[];
          };
        };
      };
    };
    const step = schema.definitions.steps.additionalProperties;

    expect(step.properties.action.enum).toEqual(['session.start']);
    const only = step.oneOf[0] as (typeof step.oneOf)[number];
    expect(only.required).toEqual(['action', 'prompt']);
    expect(only.properties['action']).toMatchObject({
      const: 'session.start',
      title: 'Open a session',
    });
    expect(only.properties['prompt']).toEqual({
      title: 'Prompt',
      description: t('workflowField.prompt.help'),
    });
    expect(only.properties['waitFor']).toMatchObject({ enum: ['turn'] });
    expect(only.properties['maxVisits']).toMatchObject({ type: 'integer', maximum: 10 });
    expect(only.properties['timeout']).not.toHaveProperty('maximum');
    expect(only.properties['closeAfter']).toMatchObject({ type: 'boolean' });
    expect(only.properties['allow']).toMatchObject({ type: 'array', maxItems: 50 });
    expect(only.properties['remediations']).not.toHaveProperty('maxItems');
    expect(only.properties['steps']).toMatchObject({ $ref: '#/definitions/steps' });
    expect(workflowModelPath('wf/1')).toBe('workflow-editor/wf%2F1.workflow.yaml');
  });

  it('gives the schema to an engine that completes, says when it fails, and nothing to one that does not', async () => {
    const describeYaml = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('worker'));
    const warn = vi.spyOn(logger, 'warn');
    const engine = { ...createPlainEngine(), describeYaml } as CodeEditorEngine;
    const { rerender } = renderHook(({ actions }) => useWorkflowText(engine, actions), {
      wrapper: providers(),
      initialProps: { actions: [anAction('notify')] },
    });
    expect(describeYaml).toHaveBeenCalledWith(
      WORKFLOW_MODEL_MATCH,
      expect.objectContaining({ type: 'object' }),
    );
    rerender({ actions: [anAction('wait')] });
    await waitFor(() => {
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ op: 'workflowEditor.completion', outcome: 'failed' }),
        'the completion of the text did not load',
      );
    });
    renderHook(() => useWorkflowText(createPlainEngine(), [anAction('notify')]), {
      wrapper: providers(),
    });
    renderHook(() => useWorkflowText(engine, null), { wrapper: providers() });
    expect(describeYaml).toHaveBeenCalledTimes(2);
  });
});

describe('the choice between the text and the drawing — plan 36, B-12', () => {
  const graph = aGraph(
    [
      aNode('group', 'group', undefined, { lines: { start: 5, end: 20 } }),
      aNode('inner', 'notify', undefined, {
        lines: { start: 8, end: 10 },
        errors: [
          { path: 'steps.group.steps.inner', line: 8, column: 3, messageKey: 'k', params: {} },
        ],
      }),
      aNode('$end', 'end'),
    ],
    [],
  );

  it('selects the whole lines of a node, and finds the innermost node of a line', () => {
    const lines = linesOf(graph, 'inner');
    expect(lines).toEqual({
      startLine: 8,
      startColumn: 1,
      endLine: 10,
      endColumn: Number.MAX_SAFE_INTEGER,
    });
    // The cursor, at the end of the selection, stays in the node chosen (D-46).
    expect(holds(graph, 'inner', lines?.endLine ?? 0)).toBe(true);
    expect(linesOf(graph, '$end')).toBeNull();
    expect(linesOf(graph, null)).toBeNull();
    expect(nodeAtLine(graph, 9)).toBe('inner');
    expect(nodeAtLine(graph, 15)).toBe('group');
    expect(nodeAtLine(graph, 1)).toBeNull();
    expect(holds(graph, 'group', 9)).toBe(true);
    expect(holds(graph, 'inner', 15)).toBe(false);
    expect(holds(graph, null, 9)).toBe(false);
  });

  it('finds the node of an error, and none for a field at the top — S-60', () => {
    expect(
      nodeOfIssue(graph, {
        path: 'steps.group.steps.inner',
        line: 8,
        column: 3,
        messageKey: 'k',
        params: {},
      }),
    ).toBe('inner');
    expect(
      nodeOfIssue(graph, { path: 'limits', line: 2, column: 1, messageKey: 'k', params: {} }),
    ).toBeNull();
  });
});

describe('the models the editor keeps — plan 36, S-44', () => {
  it('remembers the version a text was opened at, and keeps the markers given last', () => {
    const engine = createPlainEngine();
    const model = workflowModel(engine, 'wf-1', 'a: 1');
    expect(openedVersion(model)).toBe(model.version());
    expect(openedVersion(engine.createModel({ content: 'x', eol: 'lf', language: 'yaml' }))).toBe(
      1,
    );
    model.setMarkers([{ line: 1, column: 1, message: 'bad', severity: 'error' }]);
    expect((model as unknown as { markers(): unknown[] }).markers()).toHaveLength(1);
  });
});
