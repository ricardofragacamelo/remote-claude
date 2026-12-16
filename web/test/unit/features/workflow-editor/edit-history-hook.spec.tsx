import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import type { WorkflowGraph, WorkflowGraphNode } from '@remote-claude/contracts';

import { createPlainEngine } from '@/features/editor/lib/plain-engine';
import type { TextModel } from '@/features/editor';
import { useCanvasEditing } from '@/features/workflow-editor/hooks/useCanvasEditing';
import { useEditHistory } from '@/features/workflow-editor/hooks/useEditHistory';
import type { EditorTools } from '@/features/workflow-editor/hooks/useEditorTools';
import type { WorkflowDocument } from '@/features/workflow-editor/hooks/useWorkflowDocument';
import { historyWords } from '@/features/workflow-editor/lib/history-words';
import type { DocumentOperation } from '@/features/workflow-editor/lib/workflow-document';
import {
  forgetWorkflowModels,
  workflowModel,
} from '@/features/workflow-editor/lib/workflow-models';
import { providers } from '../../../support/render';
import { anAction } from '../../../support/workflow-editor';
import { aGraph, aNode } from '../../../support/workflow-graph';

afterEach(() => {
  forgetWorkflowModels();
});

function model(): TextModel {
  return workflowModel(createPlainEngine(), 'wf-1', 'a: 0');
}

describe('the history held by the model — plan 40, B-17, R-03', () => {
  it('names each edit, goes back and forth on the stack of the text, and forgets on a reload', () => {
    const text = model();
    const { result } = renderHook(() => useEditHistory(text));

    act(() => {
      result.current.mark({ key: 'one' });
      text.setValue('a: 1');
    });
    act(() => {
      result.current.mark({ key: 'two' });
      text.setValue('a: 2');
    });
    expect(result.current.state.entries.map((entry) => entry.words.key)).toEqual([
      'workflowEditor.history.opened',
      'one',
      'two',
    ]);

    act(() => {
      result.current.go(0);
    });
    expect(text.getValue()).toBe('a: 0');
    expect(result.current.state.current).toBe(0);
    act(() => {
      result.current.go(2);
    });
    expect(text.getValue()).toBe('a: 2');

    act(() => {
      result.current.go(9);
      result.current.reset();
    });
    expect(result.current.state.entries).toHaveLength(1);
  });

  it('stops going when the stack has nothing more, and does nothing without a model', () => {
    const text = model();
    const { result } = renderHook(() => useEditHistory(text));
    act(() => {
      text.setValue('a: 5');
    });
    act(() => {
      text.reload('a: 9');
    });
    // The text says it is elsewhere: going back to the opened one finds no step to take.
    act(() => {
      result.current.go(0);
    });
    expect(text.getValue()).toBe('a: 9');

    const empty = renderHook(() => useEditHistory(null));
    act(() => {
      empty.result.current.go(0);
      empty.result.current.reset();
    });
    expect(empty.result.current.state.entries).toHaveLength(1);
  });
});

describe('the words of every operation in the history — plan 40, S-82', () => {
  it('has a key for each, with the step it is about', () => {
    const operations: DocumentOperation[] = [
      { kind: 'removeStep', name: 'a' },
      { kind: 'position', node: 'a', x: 0, y: 0 },
      { kind: 'setCondition', step: 'a', branch: 0, when: {} },
      { kind: 'moveInto', name: 'a', group: null },
      {
        kind: 'insertBetween',
        name: 'a',
        action: 'notify',
        from: 'x',
        to: 'y',
        link: 'next',
        branch: null,
      },
      { kind: 'duplicate', name: 'a', as: 'b' },
    ];
    for (const operation of operations) {
      expect(historyWords(operation).params).toEqual({ step: 'a' });
    }
    expect(historyWords({ kind: 'setField', step: 's', field: 'f', value: 1 }).params).toEqual({
      step: 's',
      field: 'f',
    });
    expect(historyWords({ kind: 'link', from: 'a', to: 'b' }).params).toEqual({
      from: 'a',
      to: 'b',
    });
    expect(historyWords({ kind: 'unlink', from: 'a', to: 'b' }).params).toEqual({
      from: 'a',
      to: 'b',
    });
    expect(historyWords({ kind: 'removeSteps', names: ['a', 'b'] }).params).toEqual({
      steps: 'a, b',
    });
    expect(historyWords({ kind: 'wrap', names: [], group: 'g', action: 'repeat' }).params).toEqual({
      group: 'g',
    });
    expect(historyWords({ kind: 'positions', moves: [] }).params).toEqual({ count: 0 });
    expect(historyWords({ kind: 'setTopField', field: 'name', value: 'x' }).params).toEqual({
      field: 'name',
    });
  });
});

describe('the editing of the canvas, the hook alone — plan 40, B-08', () => {
  const graph: WorkflowGraph = aGraph(
    [
      aNode('a', 'notify', { x: 0, y: 0 }, { action: 'notify' }),
      aNode('b', 'check', { x: 0, y: 100 }, { action: 'unknown.one' }),
    ],
    [],
  );

  function editing(tools: Partial<EditorTools>) {
    const choose = vi.fn();
    const onNotice = vi.fn();
    const document = { model: null, text: 'steps: {}' } as unknown as WorkflowDocument;
    const hook = renderHook(
      () =>
        useCanvasEditing({
          document,
          tools: { lastRefusal: () => 'refused', ...tools } as EditorTools,
          graph,
          actions: [anAction('notify', { node: 'notify' })],
          selected: 'a',
          choose,
          showText: vi.fn(),
          focusPalette: vi.fn(),
          extraItems: (id) => [{ key: 'ask', label: `ask about ${id}`, onSelect: vi.fn() }],
          onNotice,
        }),
      { wrapper: providers() },
    );
    return { hook, choose, onNotice };
  }

  it('ends the menu with the items of other features, and turns the edits off while the text loads', () => {
    const { hook } = editing({});
    const items = hook.result.current.editing.menuOf('a');
    expect(items.at(-1)?.label).toBe('ask about a');
    expect(items.find((item) => item.key === 'duplicate')?.disabled).toBe(true);
  });

  it('says why a duplicate or a rename did nothing, and chooses nothing then', () => {
    const { hook, choose, onNotice } = editing({ duplicate: () => null, rename: () => false });
    act(() => {
      hook.result.current.editing
        .menuOf('a')
        .find((item) => item.key === 'duplicate')
        ?.onSelect();
    });
    act(() => {
      hook.result.current.editing.onRenamed('a', 'b');
    });
    expect(onNotice).toHaveBeenCalledWith('refused');
    expect(choose).not.toHaveBeenCalled();
  });

  it('lets go of the choice when the canvas chooses none, and says why the "+" put nothing', () => {
    const { hook, choose, onNotice } = editing({ insertOn: () => null });
    act(() => {
      hook.result.current.editing.onSelectMany([]);
    });
    expect(choose).toHaveBeenCalledWith(null);

    act(() => {
      hook.result.current.editing.onInsertAsk(
        {
          id: 'a>b',
          from: 'a',
          to: 'b',
          kind: 'next',
          branch: null,
          condition: null,
          maxVisits: null,
          reason: null,
          points: [],
        },
        { x: 1, y: 2 },
      );
    });
    const picker = hook.result.current.insertMenu as React.ReactElement<{
      onPick(action: ReturnType<typeof anAction>): void;
      onClose(): void;
    }>;
    act(() => {
      picker.props.onPick(anAction('notify'));
    });
    expect(onNotice).toHaveBeenCalledWith('refused');
    expect(choose).toHaveBeenCalledTimes(1);
    expect(hook.result.current.insertMenu).toBeNull();
  });

  it('words an action by the catalogue, and a node the catalogue lacks by its kind', () => {
    const { hook } = editing({});
    const [a, b] = graph.nodes as [WorkflowGraphNode, WorkflowGraphNode];
    expect(hook.result.current.editing.labelOf(a)).not.toBe('');
    expect(hook.result.current.editing.labelOf(b)).not.toBe('');
  });
});
