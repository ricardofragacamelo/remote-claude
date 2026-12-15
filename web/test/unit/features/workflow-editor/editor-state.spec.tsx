import { afterEach, describe, expect, it } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { createPlainEngine } from '@/features/editor/lib/plain-engine';
import {
  readEditorLayout,
  useEditorLayout,
} from '@/features/workflow-editor/hooks/useEditorLayout';
import {
  forgetWorkflowModels,
  textOfWorkflow,
  workflowModel,
} from '@/features/workflow-editor/lib/workflow-models';
import { VISITOR_PREFIX } from '@/shared/lib/visitor-storage';

afterEach(() => {
  forgetWorkflowModels();
  localStorage.clear();
});

const user = { isUserInteraction: true } as never;
const settled = { isUserInteraction: false } as never;

describe('the layout the editor keeps — plan 36, S-32, S-83', () => {
  it('keeps the panels the person dragged, and not the ones the panels settled on', () => {
    const { result } = renderHook(() => useEditorLayout('wf-1'));

    act(() => {
      result.current.columnsChanged({ flow: 60, side: 40 }, user);
      result.current.rowsChanged({ text: 70, node: 30 }, user);
      result.current.columnsChanged({ flow: 10, side: 90 }, settled);
      result.current.rowsChanged({ text: 10, node: 90 }, settled);
    });

    expect(readEditorLayout('wf-1')).toMatchObject({
      columns: { flow: 60, side: 40 },
      rows: { text: 70, node: 30 },
    });
    expect(result.current.layout.columns).toEqual({ flow: 60, side: 40 });
  });

  it('closes a group drawn open and opens one drawn closed, per workflow', () => {
    const { result } = renderHook(() => useEditorLayout('wf-1'));
    act(() => {
      result.current.toggleGroup('each', false);
    });
    expect(readEditorLayout('wf-1')).toMatchObject({ closed: ['each'], opened: [] });
    act(() => {
      result.current.toggleGroup('each', true);
    });
    expect(readEditorLayout('wf-1')).toMatchObject({ closed: [], opened: ['each'] });
    expect(readEditorLayout('wf-2')).toMatchObject({ closed: [], opened: [] });
  });

  it('reads the default for anything it does not recognise', () => {
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.columns`, JSON.stringify([1, 2]));
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.rows`, JSON.stringify({ text: 'big' }));
    localStorage.setItem(
      `${VISITOR_PREFIX}workflowEditor.groups.wf-1`,
      JSON.stringify({ closed: [1, 'a'] }),
    );
    expect(readEditorLayout('wf-1')).toEqual({
      columns: undefined,
      arrangements: {},
      rows: undefined,
      mode: 'design',
      panels: { palette: true, problems: true, assistant: false },
      flowView: null,
      closed: ['a'],
      opened: [],
      focus: false,
    });
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.columns`, JSON.stringify({}));
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.groups.wf-1`, JSON.stringify('x'));
    expect(readEditorLayout('wf-1')).toMatchObject({ columns: undefined, closed: [], opened: [] });
  });
});

describe('the mode Configuration and the focus — plan 40, B-14, B-21', () => {
  it('reads the mode Configuration and the focus kept, and a focus that is no flag as off — S-101', () => {
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.mode`, JSON.stringify('config'));
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.focus`, JSON.stringify(true));
    expect(readEditorLayout('wf-1')).toMatchObject({ mode: 'config', focus: true });

    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.focus`, JSON.stringify('yes'));
    expect(readEditorLayout('wf-1').focus).toBe(false);
  });

  it('keeps the focus set', () => {
    const { result } = renderHook(() => useEditorLayout('wf-1'));
    act(() => {
      result.current.setFocus(true);
    });
    expect(result.current.layout.focus).toBe(true);
    expect(readEditorLayout('wf-1').focus).toBe(true);
  });
});

describe('the mode, the panels and the arrangements — plan 39, B-11', () => {
  it('keeps the mode, what is open, and the columns of each arrangement — S-51', () => {
    const { result } = renderHook(() => useEditorLayout('wf-1'));
    act(() => {
      result.current.setMode('text');
      result.current.togglePanel('assistant');
      result.current.togglePanel('palette', false);
    });
    act(() => {
      result.current.columnsChanged(
        { text: 40, flow: 30, assistant: 30 },
        { isUserInteraction: true },
      );
    });
    act(() => {
      result.current.columnsChanged({ text: 10, flow: 90 }, { isUserInteraction: false });
    });

    const kept = readEditorLayout('wf-1');
    expect(kept).toMatchObject({
      mode: 'text',
      panels: { palette: false, problems: true, assistant: true },
      columns: { text: 40, flow: 30, assistant: 30 },
    });
    // Each arrangement keeps its own columns: the drawing alone has none kept yet.
    act(() => {
      result.current.setMode('design');
      result.current.togglePanel('assistant');
    });
    expect(result.current.layout.columns).toBeUndefined();
    act(() => {
      result.current.setMode('text');
      result.current.togglePanel('assistant', true);
    });
    expect(result.current.layout.columns).toEqual({ text: 40, flow: 30, assistant: 30 });
  });

  it('keeps the view of the drawing across the modes, and reads an odd one as none', () => {
    const { result } = renderHook(() => useEditorLayout('wf-1'));
    act(() => {
      result.current.setFlowView('list');
    });
    expect(readEditorLayout('wf-2').flowView).toBe('list');
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.flowView`, JSON.stringify('grid'));
    expect(readEditorLayout('wf-1').flowView).toBeNull();
  });

  it('reads each flag on its own and drops an arrangement that is not sizes — S-52', () => {
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.mode`, JSON.stringify('sideways'));
    localStorage.setItem(
      `${VISITOR_PREFIX}workflowEditor.panels`,
      JSON.stringify({ palette: 'yes', problems: false }),
    );
    localStorage.setItem(
      `${VISITOR_PREFIX}workflowEditor.arrangements`,
      JSON.stringify({ design: 'wide', text: { text: 50, flow: 50 } }),
    );
    expect(readEditorLayout('wf-1')).toMatchObject({
      mode: 'design',
      panels: { palette: true, problems: false, assistant: false },
      arrangements: { text: { text: 50, flow: 50 } },
    });
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.panels`, JSON.stringify(3));
    localStorage.setItem(`${VISITOR_PREFIX}workflowEditor.arrangements`, JSON.stringify([1]));
    expect(readEditorLayout('wf-1')).toMatchObject({
      panels: { palette: true, problems: true, assistant: false },
      arrangements: {},
    });
  });
});

describe('the models of the editor — plan 36, B-10', () => {
  it('shares one model per workflow, and opens it again from the text given', () => {
    const engine = createPlainEngine();
    const first = workflowModel(engine, 'wf-1', 'a: 1');
    first.setValue('a: 2');

    expect(workflowModel(engine, 'wf-1', 'a: 2')).toBe(first);
    expect(workflowModel(engine, 'wf-1', 'a: 3').getValue()).toBe('a: 3');
    expect(workflowModel(engine, 'wf-2', 'b: 1')).not.toBe(first);

    expect(textOfWorkflow('wf-1')).toBe('a: 3');
    expect(textOfWorkflow('wf-9')).toBeNull();
    forgetWorkflowModels();
    expect(workflowModel(engine, 'wf-1', 'a: 1')).not.toBe(first);
  });
});
