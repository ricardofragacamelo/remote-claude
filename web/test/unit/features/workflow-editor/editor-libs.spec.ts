import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useEditorTools } from '@/features/workflow-editor/hooks/useEditorTools';
import type { WorkflowDocument } from '@/features/workflow-editor/hooks/useWorkflowDocument';
import { draftOf, whenOf } from '@/features/workflow-editor/lib/condition-rows';
import { fieldProblem } from '@/features/workflow-editor/lib/field-values';
import {
  inputNames,
  nodeOfText,
  readStep,
  stepsBefore,
} from '@/features/workflow-editor/lib/step-reading';
import { applyOperation } from '@/features/workflow-editor/lib/workflow-document';
import type { DocumentOperation } from '@/features/workflow-editor/lib/workflow-document';
import { providers } from '../../../support/render';
import { anAction } from '../../../support/workflow-editor';
import { aGraph, aNode, anEdge } from '../../../support/workflow-graph';

const [PROMPT] = anAction('x').fields;
const field = (type: string, more: Record<string, unknown> = {}) => ({
  ...(PROMPT as NonNullable<typeof PROMPT>),
  type: type as NonNullable<typeof PROMPT>['type'],
  required: false,
  ...more,
});

describe('the rows of a condition — plan 36, B-16, S-78', () => {
  it('reads an empty branch as one blank comparison', () => {
    expect(draftOf(null)).toEqual({
      rows: [{ path: '', operator: 'equals', value: '' }],
      join: 'all',
      negated: false,
    });
  });

  it('reads a negation, a list joined by all or any, and a lone comparison', () => {
    expect(draftOf({ not: { 'steps.a.output.ok': { equals: true } } })).toEqual({
      rows: [{ path: 'steps.a.output.ok', operator: 'equals', value: 'true' }],
      join: 'all',
      negated: true,
    });
    expect(draftOf({ any: [{ a: { in: ['x', 'y'] } }, { b: { matches: '^v' } }] })).toEqual({
      rows: [
        { path: 'a', operator: 'in', value: '["x","y"]' },
        { path: 'b', operator: 'matches', value: '^v' },
      ],
      join: 'any',
      negated: false,
    });
    expect(draftOf({ all: [{ c: { exists: true } }] }).join).toBe('all');
  });

  it('reads an operator it does not know, or a comparison with none, as equals', () => {
    expect(draftOf({ a: { weird: 1 } }).rows).toEqual([
      { path: 'a', operator: 'equals', value: '1' },
    ]);
    expect(draftOf({ a: 'plain' }).rows).toEqual([{ path: 'a', operator: 'equals', value: '' }]);
    expect(draftOf({}).rows).toEqual([{ path: '', operator: 'equals', value: '' }]);
  });

  it('writes the rows back: values as JSON when they read so, presence as a flag, blank rows left out', () => {
    expect(
      whenOf({
        rows: [
          { path: ' a ', operator: 'equals', value: '3' },
          { path: 'b', operator: 'startsWith', value: 'fix' },
          { path: 'c', operator: 'exists', value: 'false' },
          { path: 'd', operator: 'isEmpty', value: '' },
          { path: '  ', operator: 'equals', value: 'x' },
        ],
        join: 'any',
        negated: true,
      }),
    ).toEqual({
      not: {
        any: [
          { a: { equals: 3 } },
          { b: { startsWith: 'fix' } },
          { c: { exists: false } },
          { d: { isEmpty: true } },
        ],
      },
    });
    expect(
      whenOf({
        rows: [{ path: 'a', operator: 'equals', value: 'yes' }],
        join: 'all',
        negated: false,
      }),
    ).toEqual({ a: { equals: 'yes' } });
  });
});

describe('the problems of a field — plan 36, B-15, S-74', () => {
  it('asks a required field, and lets an optional one go empty', () => {
    expect(fieldProblem(field('text', { required: true }), '')).toBe('required');
    expect(fieldProblem(field('text', { required: true }), null)).toBe('required');
    expect(fieldProblem(field('text'), undefined)).toBeNull();
  });

  it('refuses a duration that is not one, and takes one that is', () => {
    expect(fieldProblem(field('duration'), '10x')).toBe('duration');
    expect(fieldProblem(field('duration'), '1h30m')).toBeNull();
  });

  it('refuses a number that is not whole or is negative, and one past the ceiling', () => {
    expect(fieldProblem(field('number'), 'ten')).toBe('number');
    expect(fieldProblem(field('number'), 1.5)).toBe('number');
    expect(fieldProblem(field('number'), -1)).toBe('number');
    expect(fieldProblem(field('number', { max: 10 }), 11)).toBe('ceiling');
    expect(fieldProblem(field('number', { max: 10 }), 10)).toBeNull();
    expect(fieldProblem(field('number', { max: null }), 1_000)).toBeNull();
  });

  it('says nothing of a text', () => {
    expect(fieldProblem(field('template'), '{{ inputs.x }}')).toBeNull();
  });
});

describe('reading a step from the text — plan 36, B-15', () => {
  const TEXT = [
    'inputs:',
    '  repo: { type: text }',
    '  count: { type: number }',
    'steps:',
    '  each:',
    '    action: foreach',
    '    steps:',
    '      fix:',
    '        action: notify',
    '        message: m',
    '  pick:',
    '    action: notify',
    '    message: m',
    '    next:',
    '      - when: { a: { equals: 1 } }',
    '        goto: each',
    '      - goto: done',
    '      - fail: broken',
    '      - plain',
    '  done:',
    '    action: notify',
    '    message: m',
    '    next: pick',
    '  flat: x',
    '',
  ].join('\n');

  it('finds a step however deep, with its fields and its ways out', () => {
    expect(readStep(TEXT, 'fix')?.fields).toEqual({ action: 'notify', message: 'm' });
    expect(readStep(TEXT, 'fix')?.exits).toEqual([]);
    expect(readStep(TEXT, 'pick')?.exits).toEqual([
      { to: 'each', branch: 0, when: { a: { equals: 1 } } },
      { to: 'done', branch: 1, when: null },
    ]);
    expect(readStep(TEXT, 'done')?.exits).toEqual([{ to: 'pick', branch: null, when: null }]);
  });

  it('finds nothing for a step that is not a map, is not there, or a text that does not read', () => {
    expect(readStep(TEXT, 'flat')).toBeNull();
    expect(readStep(TEXT, 'nope')).toBeNull();
    expect(readStep('steps: [unclosed', 'a')).toBeNull();
    expect(readStep('just text', 'a')).toBeNull();
  });

  it('reads a step the drawing does not have yet as a node, its kind by the catalogue', () => {
    const actions = [anAction('notify', { node: 'notify' }), anAction('odd', { node: 'nowhere' })];
    expect(nodeOfText(TEXT, 'pick', actions)).toMatchObject({
      id: 'pick',
      kind: 'notify',
      action: 'notify',
    });
    expect(nodeOfText('steps:\n  x: { action: odd }\n', 'x', actions)?.kind).toBe('step');
    expect(nodeOfText('steps:\n  x: { prompt: p }\n', 'x', actions)).toMatchObject({
      kind: 'step',
      action: null,
    });
    expect(nodeOfText(TEXT, 'nope', actions)).toBeNull();
  });

  it('names the inputs a text declares — none when it declares none', () => {
    expect(inputNames(TEXT)).toEqual(['repo', 'count']);
    expect(inputNames('steps: {}')).toEqual([]);
    expect(inputNames('- a list')).toEqual([]);
  });

  it('names the steps that may run before one, loops left out', () => {
    const graph = aGraph(
      [
        aNode('a', 'notify'),
        aNode('b', 'notify'),
        aNode('c', 'notify'),
        aNode('$trigger', 'trigger'),
      ],
      [anEdge('$trigger', 'a'), anEdge('a', 'b'), anEdge('b', 'c'), anEdge('c', 'a', 'loopBack')],
    );
    expect([...stepsBefore(graph, 'c')].sort()).toEqual(['a', 'b']);
    expect(stepsBefore(graph, 'a')).toEqual([]);
  });
});

describe('the gestures as edits — plan 36, B-11, B-16, S-53', () => {
  const TEXT = [
    'steps:',
    '  a:',
    '    action: notify',
    '    message: m',
    '    next: b',
    '  b:',
    '    action: notify',
    '    message: m',
    '  c:',
    '    action: notify',
    '    message: m',
    '',
  ].join('\n');

  function tools() {
    let text = TEXT;
    const document = {
      model: null,
      get text() {
        return text;
      },
      dirty: false,
      apply: (operation: DocumentOperation) => {
        const result = applyOperation(text, operation);
        if (result.kind === 'edited') {
          text = result.text;
        }
        return result;
      },
      undo: vi.fn(),
      redo: vi.fn(),
      canUndo: false,
      canRedo: false,
      saved: vi.fn(),
      reload: vi.fn(),
      replace: vi.fn(),
      history: { entries: [], current: 0 },
      go: vi.fn(),
    } satisfies WorkflowDocument;
    const hook = renderHook(() => useEditorTools(document), { wrapper: providers() });
    return { hook, text: () => text };
  }

  it('removes a step nothing points at at once, and asks first for one another step names', () => {
    const { hook, text } = tools();
    act(() => {
      hook.result.current.remove('c');
    });
    expect(text()).not.toContain('  c:');
    act(() => {
      hook.result.current.remove('b');
    });
    expect(hook.result.current.removal).toEqual({ step: 'b', references: ['a'] });
    act(() => {
      hook.result.current.cancelRemoval();
    });
    expect(hook.result.current.removal).toBeNull();
    expect(text()).toContain('  b:');
    act(() => {
      hook.result.current.remove('b');
    });
    act(() => {
      hook.result.current.confirmRemoval();
    });
    expect(text()).not.toContain('  b:');
    expect(hook.result.current.removal).toBeNull();
  });

  it('confirms nothing when nothing waits, says a refusal, and clears it on the next edit', () => {
    const { hook, text } = tools();
    act(() => {
      hook.result.current.confirmRemoval();
    });
    expect(text()).toBe(TEXT);
    act(() => {
      hook.result.current.link('a', 'a');
    });
    expect(hook.result.current.refusal).not.toBeNull();
    expect(hook.result.current.askVisits).toBe('a');
    act(() => {
      hook.result.current.unlink('a', 'nowhere');
    });
    act(() => {
      hook.result.current.move('a', 10.4, 20.6);
    });
    expect(hook.result.current.refusal).toBeNull();
    expect(text()).toContain('a: { x: 10, y: 21 }');
    act(() => {
      hook.result.current.rearrange();
    });
    expect(text()).not.toContain('layout:');
    expect(hook.result.current.add('notify', 'zzz')).toBeNull();
    act(() => {
      hook.result.current.loopWith('nowhere', 2);
    });
    expect(hook.result.current.askVisits).toBe('a');
  });
});
