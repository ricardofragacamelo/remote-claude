import { describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';
import { parse } from 'yaml';

import { useEditorTools } from '@/features/workflow-editor/hooks/useEditorTools';
import type { WorkflowDocument } from '@/features/workflow-editor/hooks/useWorkflowDocument';
import { STEPS_FRAGMENT } from '@/features/workflow-editor/lib/document-gestures';
import { applyOperation } from '@/features/workflow-editor/lib/workflow-document';
import type { DocumentOperation } from '@/features/workflow-editor/lib/workflow-document';
import { providers, translator } from '../../../support/render';
import { anEdge } from '../../../support/workflow-graph';

const TEXT = [
  'format: remote-claude/workflow@1',
  'name: tools',
  'trigger: { on: manual }',
  'steps:',
  '  a:',
  '    action: notify',
  '    message: one',
  '  b:',
  '    action: notify',
  '    message: two',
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
  return {
    hook,
    text: () => text,
    steps: () => Object.keys((parse(text) as { steps: object }).steps),
  };
}

describe('the tools of plan 40 — B-07…B-21', () => {
  it('puts a step on a link with the name of its verb, and says why when it cannot — S-25, S-94', () => {
    const { hook, steps } = tools();
    let added: string | null = null;
    act(() => {
      added = hook.result.current.insertOn(anEdge('a', 'b'), 'verify', 'command: "npm test"');
    });
    const verb = translator('en')('workflowEditor.stepName.verify').toLowerCase();
    expect(added).toBe(verb);
    expect(steps()).toEqual(['a', verb, 'b']);

    act(() => {
      added = hook.result.current.insertOn(anEdge('a', 'nowhere'), 'notify');
    });
    expect(added).toBeNull();
    expect(hook.result.current.lastRefusal()).not.toBeNull();
  });

  it('duplicates, wraps and takes several out — and says null when a step is not there', () => {
    const { hook, steps } = tools();
    let made: string | null = null;
    act(() => {
      made = hook.result.current.duplicate('a');
    });
    expect(made).toBe('a-2');
    act(() => {
      made = hook.result.current.duplicate('nobody');
    });
    expect(made).toBeNull();
    act(() => {
      made = hook.result.current.wrap(['a', 'a-2'], 'foreach');
    });
    expect(made).not.toBeNull();
    act(() => {
      made = hook.result.current.wrap(['nobody'], 'repeat');
    });
    expect(made).toBeNull();
    act(() => {
      hook.result.current.removeMany(['b']);
    });
    expect(steps()).not.toContain('b');
  });

  it('pastes a fragment, and moves several nodes as one edit', () => {
    const { hook, steps, text } = tools();
    let went = false;
    act(() => {
      went = hook.result.current.paste(
        `${STEPS_FRAGMENT}\nc: { action: notify, message: c }\n`,
        'a',
      );
    });
    expect(went).toBe(true);
    expect(steps()).toEqual(['a', 'c', 'b']);
    act(() => {
      hook.result.current.moveMany([
        { id: 'a', x: 1, y: 2 },
        { id: 'b', x: 3, y: 4 },
      ]);
    });
    expect((parse(text()) as { layout: object }).layout).toEqual({
      a: { x: 1, y: 2 },
      b: { x: 3, y: 4 },
    });
  });

  it('writes, changes, moves and takes out a note', () => {
    const { hook, text } = tools();
    act(() => {
      hook.result.current.addNote(5, 6);
    });
    const [note] = (parse(text()) as { layout: { $notes: { id: string }[] } }).layout.$notes;
    const id = (note as { id: string }).id;
    act(() => {
      hook.result.current.editNote(id, 'hello');
    });
    act(() => {
      hook.result.current.moveNote(id, 7, 8);
    });
    expect((parse(text()) as { layout: { $notes: unknown[] } }).layout.$notes).toEqual([
      { id, x: 7, y: 8, text: 'hello' },
    ]);
    act(() => {
      hook.result.current.removeNote(id);
    });
    expect(text()).not.toContain('$notes');
  });

  it('changes a field of the top, and turns the drawing both ways — S-68, S-75', () => {
    const { hook, text } = tools();
    act(() => {
      hook.result.current.topField('name', 'renamed');
    });
    expect(text()).toContain('name: renamed\n');
    act(() => {
      hook.result.current.direct('right');
    });
    expect(text()).toContain('$direction: right');
    act(() => {
      hook.result.current.direct('down');
    });
    expect(text()).not.toContain('layout');
  });
});
