import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { FlowCanvas, FlowStepList, setCanvasLoader } from '@/features/workflow-flow';
import type { CanvasEditing, WorkflowGraphViewProps } from '@/features/workflow-flow';
import { gestures } from '@/features/workflow-flow/components/WorkflowGraphView';
import { reactFlowPage } from '../../../support/react-flow';
import { render, translator } from '../../../support/render';
import { aGraph, aNode, anEdge } from '../../../support/workflow-graph';

const t = translator('en');

let restore: () => void = () => undefined;

beforeAll(() => {
  restore = reactFlowPage();
});

afterAll(() => {
  restore();
});

afterEach(() => {
  setCanvasLoader();
  vi.restoreAllMocks();
});

const GRAPH = aGraph(
  [
    aNode('$trigger', 'trigger', { x: 0, y: 0 }),
    aNode('first', 'notify', { x: 0, y: 100 }),
    aNode('second', 'check', { x: 0, y: 220 }, { description: 'Runs the TESTS of the project.' }),
    aNode('$end', 'end', { x: 0, y: 340 }),
  ],
  [
    anEdge('$trigger', 'first'),
    anEdge('first', 'second'),
    anEdge('second', 'first', 'loopBack', { maxVisits: 3 }),
    anEdge('second', '$end'),
  ],
  { notes: [{ id: 'n1', x: 300, y: 40, text: 'Check the ceiling' }] },
);

function anEditing(overrides: Partial<CanvasEditing> = {}): CanvasEditing {
  return {
    selection: new Set(),
    onSelectMany: vi.fn(),
    onMovedMany: vi.fn(),
    onInsertAsk: vi.fn(),
    menuOf: (id) => [
      { key: 'duplicate', label: `Duplicate ${id}`, shortcut: 'Ctrl+D', onSelect: vi.fn() },
      { key: 'remove', label: 'Remove', destructive: true, onSelect: vi.fn() },
    ],
    renaming: null,
    onRenamed: vi.fn(),
    onNoteAdd: vi.fn(),
    onNoteEdit: vi.fn(),
    onNoteMove: vi.fn(),
    onNoteRemove: vi.fn(),
    searching: false,
    onSearchClose: vi.fn(),
    labelOf: (node) => (node.kind === 'check' ? 'Verification' : 'Notice'),
    ...overrides,
  };
}

function canvas(props: Partial<WorkflowGraphViewProps> = {}) {
  const onSelect = vi.fn();
  render(
    <div style={{ width: 800, height: 600 }}>
      <FlowCanvas
        graph={GRAPH}
        label="Flow of review"
        selected={null}
        onSelect={onSelect}
        {...props}
      />
    </div>,
  );
  return { onSelect, user: userEvent.setup() };
}

const nodeOf = (id: string) =>
  document.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`);

async function drawn(): Promise<void> {
  await waitFor(() => {
    expect(nodeOf('first')).not.toBeNull();
  });
}

describe('the "+" of a link — plan 40, B-07', () => {
  it('puts one on each link a step can go on, named by its two ends, but not on a loop — S-31', async () => {
    canvas({ editing: anEditing() });
    await drawn();

    expect(
      screen.getByRole('button', {
        name: t('workflowFlow.edge.insert', { from: 'first', to: 'second' }),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', {
        name: t('workflowFlow.edge.insert', {
          from: t('workflowFlow.kind.trigger'),
          to: 'first',
        }),
      }),
    ).toBeInTheDocument();
    expect(document.querySelectorAll('[data-insert]')).toHaveLength(3);
  });

  it('tells the editor which link and where, on the press of a pointer and on a key', async () => {
    const editing = anEditing();
    const { user } = canvas({ editing });
    await drawn();
    const plus = screen.getByRole('button', {
      name: t('workflowFlow.edge.insert', { from: 'first', to: 'second' }),
    });
    fireEvent.pointerDown(plus, { button: 2 });
    expect(editing.onInsertAsk).not.toHaveBeenCalled();
    fireEvent.pointerDown(plus, { button: 0 });
    expect(editing.onInsertAsk).toHaveBeenCalledTimes(1);
    // A click of a pointer after its press asks nothing more.
    fireEvent.click(plus, { detail: 1 });
    plus.focus();
    await user.keyboard('{Enter}');
    expect(editing.onInsertAsk).toHaveBeenCalledTimes(2);
    expect(editing.onInsertAsk).toHaveBeenLastCalledWith(
      expect.objectContaining({ from: 'first', to: 'second' }),
      expect.objectContaining({
        x: expect.any(Number),
        y: expect.any(Number),
        height: expect.any(Number),
      }),
    );
  });

  it('is not there in a run, nor on a drawing that only reads — S-30', async () => {
    canvas();
    await drawn();
    expect(document.querySelectorAll('[data-insert]')).toHaveLength(0);
  });
});

describe('the menu of a node — plan 40, B-08', () => {
  it('opens by its ⋯, with the shortcut beside each item — S-38', async () => {
    const editing = anEditing();
    const { user } = canvas({ editing });
    await drawn();
    await user.click(
      screen.getByRole('button', { name: t('workflowFlow.node.menu', { name: 'first' }) }),
    );

    const item = await screen.findByRole('menuitem', { name: /Duplicate first/ });
    expect(item).toHaveTextContent('Ctrl+D');
  });

  it('opens by a right click, and by Shift+F10 on the node — S-38', async () => {
    const { user, onSelect } = canvas({ editing: anEditing() });
    await drawn();
    fireEvent.contextMenu(nodeOf('first') as HTMLElement);
    expect(await screen.findByRole('menuitem', { name: /Duplicate first/ })).toBeInTheDocument();
    expect(onSelect).toHaveBeenCalledWith('first');
    await user.keyboard('{Escape}');

    fireEvent.keyDown(nodeOf('second') as HTMLElement, { key: 'F10', shiftKey: true });
    expect(await screen.findByRole('menuitem', { name: /Duplicate second/ })).toBeInTheDocument();
  });

  it('has no menu on a reserved node, nor in a run', async () => {
    canvas({ editing: anEditing() });
    await drawn();
    expect(screen.getAllByRole('button', { name: /^Actions of/ })).toHaveLength(2);
  });

  it('names a step in place: Enter gives the name, Esc gives it up — S-35', async () => {
    const onRenamed = vi.fn();
    const { user } = canvas({ editing: anEditing({ renaming: 'first', onRenamed }) });
    const field = await screen.findByRole('textbox', {
      name: t('workflowFlow.node.rename', { name: 'first' }),
    });
    await user.clear(field);
    await user.type(field, 'tell{Enter}');
    expect(onRenamed).toHaveBeenCalledWith('first', 'tell');
  });

  it('gives the rename up with Esc', async () => {
    const onRenamed = vi.fn();
    const { user } = canvas({ editing: anEditing({ renaming: 'first', onRenamed }) });
    await screen.findByRole('textbox', { name: t('workflowFlow.node.rename', { name: 'first' }) });
    await user.keyboard('{Escape}');
    expect(onRenamed).toHaveBeenCalledWith('first', null);
  });
});

describe('the notes of the canvas — plan 40, B-12', () => {
  it('draws a note, writes in it by a double click and takes it out by its × — S-58, S-60', async () => {
    const editing = anEditing();
    canvas({ editing });
    const note = await screen.findByRole('note', {
      name: t('workflowFlow.note.label', { text: 'Check the ceiling' }),
    });
    // A note is dragged: its clicks are fired, not pressed, so the drag of the canvas stays out.
    fireEvent.doubleClick(note);
    const field = screen.getByRole('textbox', { name: t('workflowFlow.note.edit') });
    fireEvent.change(field, { target: { value: 'Check the ceiling soon' } });
    fireEvent.blur(field);
    expect(editing.onNoteEdit).toHaveBeenCalledWith('n1', 'Check the ceiling soon');

    fireEvent.click(screen.getByRole('button', { name: t('workflowFlow.note.remove') }));
    expect(editing.onNoteRemove).toHaveBeenCalledWith('n1');
  });

  it('says how much is left near the ceiling — S-59', async () => {
    const long = 'x'.repeat(1850);
    canvas({
      graph: { ...GRAPH, notes: [{ id: 'n1', x: 0, y: 0, text: long }] },
      editing: anEditing(),
    });
    const note = await screen.findByRole('note', {
      name: t('workflowFlow.note.label', { text: long }),
    });
    fireEvent.doubleClick(note);
    expect(screen.getByText(t('workflowFlow.note.left', { count: 150 }))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: t('workflowFlow.note.edit') })).toHaveAttribute(
      'maxLength',
      '2000',
    );
  });

  it('reads a note in a run, with no way to change it', async () => {
    canvas();
    const note = await screen.findByRole('note', {
      name: t('workflowFlow.note.label', { text: 'Check the ceiling' }),
    });
    fireEvent.doubleClick(note);
    expect(screen.queryByRole('textbox')).toBeNull();
    expect(screen.queryByRole('button', { name: t('workflowFlow.note.remove') })).toBeNull();
  });

  it('writes a note where the empty canvas is clicked twice — S-58', async () => {
    const editing = anEditing();
    canvas({ editing });
    await drawn();
    const pane = document.querySelector('.react-flow__pane') as HTMLElement;
    fireEvent.click(pane, { detail: 2, clientX: 40, clientY: 50 });
    expect(editing.onNoteAdd).toHaveBeenCalledTimes(1);
  });

  it('lists the notes apart from the steps in the list view — S-61', () => {
    render(<FlowStepList graph={GRAPH} label="Steps" selected={null} onSelect={vi.fn()} />);
    const notes = screen.getByRole('region', { name: t('workflowFlow.note.list') });
    expect(notes).toHaveTextContent('Check the ceiling');
    expect(screen.getByRole('list', { name: 'Steps' })).not.toHaveTextContent('Check the ceiling');
  });
});

describe('the edges of the notes and of the rename', () => {
  it('shows an empty note as what to do, and Esc leaves the field unchanged', async () => {
    const editing = anEditing();
    canvas({ graph: { ...GRAPH, notes: [{ id: 'n1', x: 0, y: 0, text: '' }] }, editing });
    const note = await screen.findByRole('note');
    expect(note).toHaveTextContent(t('workflowFlow.note.empty'));
    fireEvent.doubleClick(note);
    const field = screen.getByRole('textbox', { name: t('workflowFlow.note.edit') });
    fireEvent.keyDown(field, { key: 'a' });
    fireEvent.keyDown(field, { key: 'Escape' });
    expect(screen.queryByRole('textbox', { name: t('workflowFlow.note.edit') })).toBeNull();
    expect(editing.onNoteEdit).not.toHaveBeenCalled();

    // Left as it was, nothing is written.
    fireEvent.doubleClick(note);
    fireEvent.blur(screen.getByRole('textbox', { name: t('workflowFlow.note.edit') }));
    expect(editing.onNoteEdit).not.toHaveBeenCalled();
  });

  it('gives the name typed when the field of the rename is left, once', async () => {
    const onRenamed = vi.fn();
    canvas({ editing: anEditing({ renaming: 'first', onRenamed }) });
    const field = await screen.findByRole('textbox', {
      name: t('workflowFlow.node.rename', { name: 'first' }),
    });
    fireEvent.change(field, { target: { value: 'opening' } });
    fireEvent.click(field);
    fireEvent.blur(field);
    fireEvent.keyDown(field, { key: 'Enter' });
    expect(onRenamed).toHaveBeenCalledTimes(1);
    expect(onRenamed).toHaveBeenCalledWith('first', 'opening');
  });

  it('keeps a click and a double click on the ⋯ from choosing or opening the node', async () => {
    const { onSelect } = canvas({ editing: anEditing() });
    await drawn();
    const button = screen.getByRole('button', {
      name: t('workflowFlow.node.menu', { name: 'first' }),
    });
    fireEvent.doubleClick(button);
    expect(onSelect).not.toHaveBeenCalled();
  });
});

describe('finding a step — plan 40, B-11', () => {
  it('goes back with Shift+Enter, round to the last', async () => {
    const { user, onSelect } = canvas({
      editing: anEditing({ searching: true, labelOf: () => 'Notice' }),
    });
    const field = await screen.findByRole('searchbox', { name: t('workflowFlow.search.label') });
    await user.type(field, 'notice');
    await user.keyboard('{Shift>}{Enter}{/Shift}');
    expect(onSelect).toHaveBeenLastCalledWith('second');
  });

  it('says how many it found, chooses the next on Enter and closes on Esc — S-55, S-57', async () => {
    const editing = anEditing({ searching: true });
    const { user, onSelect } = canvas({ editing });
    const field = await screen.findByRole('searchbox', { name: t('workflowFlow.search.label') });
    await user.type(field, 'tests');
    expect(screen.getByText(t('workflowFlow.search.count', { at: 1, of: 1 }))).toBeInTheDocument();

    await user.keyboard('{Enter}');
    expect(onSelect).toHaveBeenCalledWith('second');
    await user.keyboard('{Escape}');
    expect(editing.onSearchClose).toHaveBeenCalled();
  });

  it('says it found nothing — S-56', async () => {
    const { user } = canvas({ editing: anEditing({ searching: true }) });
    const field = await screen.findByRole('searchbox', { name: t('workflowFlow.search.label') });
    await user.type(field, 'nothing here');
    expect(screen.getByText(t('workflowFlow.search.none'))).toBeInTheDocument();
  });

  it('passes the axe with the search, the menus and the notes', async () => {
    const { container } = render(
      <div style={{ width: 800, height: 600 }}>
        <FlowCanvas
          graph={GRAPH}
          label="Flow of review"
          selected="first"
          onSelect={vi.fn()}
          editing={anEditing({ searching: true })}
        />
      </div>,
    );
    await screen.findByRole('searchbox');
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('the gestures handed over — plan 40, B-09, B-12', () => {
  const node = (id: string, x: number, y: number) =>
    ({ id, position: { x, y }, data: {} }) as never;

  it('hands several nodes dragged as one move, and a note dragged as a note — S-43', () => {
    const editing = anEditing();
    const onMoved = vi.fn();
    const { dragged } = gestures({ editing, onMoved });

    dragged({} as never, node('first', 1.4, 2.6), [node('first', 1.4, 2.6), node('second', 5, 6)]);
    expect(editing.onMovedMany).toHaveBeenCalledWith([
      { id: 'first', x: 1, y: 3 },
      { id: 'second', x: 5, y: 6 },
    ]);
    expect(onMoved).not.toHaveBeenCalled();

    dragged({} as never, node('note:n1', 10, 20), [node('note:n1', 10, 20)]);
    expect(editing.onNoteMove).toHaveBeenCalledWith('n1', 10, 20);

    dragged({} as never, node('first', 3, 4), []);
    expect(onMoved).toHaveBeenCalledWith('first', 3, 4);
  });

  it('chooses several by a press with Shift, and leaves a plain press and a drag of the pane alone — S-42', async () => {
    const editing = anEditing({ selection: new Set(['first']) });
    const { user, onSelect } = canvas({ editing, selected: 'first' });
    await drawn();
    // A drag over the empty canvas moves it: the lasso needs Shift.
    expect(document.querySelector('.react-flow__pane')).toHaveClass('draggable');

    await user.keyboard('{Shift>}');
    await user.click(nodeOf('second') as HTMLElement);
    await user.keyboard('{/Shift}');
    expect(editing.onSelectMany).toHaveBeenCalledWith(['first', 'second']);

    vi.mocked(editing.onSelectMany).mockClear();
    await user.click(nodeOf('second') as HTMLElement);
    expect(editing.onSelectMany).not.toHaveBeenCalled();
    expect(onSelect).toHaveBeenCalledWith('second');
  });

  it('takes the choice of several from the canvas, leaves one or none to the editor, never a note — S-41', () => {
    const editing = anEditing({ selection: new Set(['first']) });
    const { selectionChanged } = gestures({ editing });
    const select = (id: string, selected: boolean) => ({ type: 'select' as const, id, selected });

    // One or none is the editor's own: the canvas proposes those when its nodes change, too.
    selectionChanged([select('first', false)]);
    selectionChanged([select('first', true)]);
    selectionChanged([{ type: 'remove' as const, id: 'third' }]);
    expect(editing.onSelectMany).not.toHaveBeenCalled();

    selectionChanged([select('second', true), select('note:n1', true)]);
    expect(editing.onSelectMany).toHaveBeenCalledWith(['first', 'second']);

    // From several back to one, by Shift+click: that one alone.
    const many = anEditing({ selection: new Set(['first', 'second']) });
    gestures({ editing: many }).selectionChanged([select('second', false)]);
    expect(many.onSelectMany).toHaveBeenCalledWith(['first']);

    gestures({}).selectionChanged([select('first', true)]);

    // A press without Shift chooses nothing on the canvas: the editor answers the click.
    const plain = anEditing({ selection: new Set(['first']) });
    gestures({ editing: plain }, () => false).selectionChanged([select('second', true)]);
    expect(plain.onSelectMany).not.toHaveBeenCalled();
  });
});

describe('the description, the direction and the zoom — plan 40, B-15, B-16, B-21', () => {
  const one = (description: string | null, extra: Partial<WorkflowGraphViewProps['graph']> = {}) =>
    aGraph([aNode('alone', 'notify', { x: 0, y: 0 }, { description })], [], {
      width: 220,
      height: 64,
      ...extra,
    });

  /** Near enough for the whole node: jsdom frames every drawing from afar, so zoom in by the controls. */
  async function near(user: ReturnType<typeof userEvent.setup>): Promise<void> {
    await waitFor(() => {
      expect(nodeOf('alone')).not.toBeNull();
    });
    for (let press = 0; press < 4; press += 1) {
      await user.click(screen.getByRole('button', { name: /zoom in/i }));
    }
    await waitFor(() => {
      expect(nodeOf('alone')?.querySelector('[data-form]')?.getAttribute('data-form')).toBe('full');
    });
  }

  it('shows two lines of the description near, and the whole on its tooltip — S-73, S-74', async () => {
    const long = `${'Tells the team. '.repeat(20)}End.`;
    const { user } = canvas({ graph: one(long) });
    await near(user);
    const node = nodeOf('alone') as HTMLElement;
    expect(node.querySelector('[data-form]')?.getAttribute('data-form')).toBe('full');
    expect(node.querySelector('.line-clamp-2')).toHaveTextContent('Tells the team.');
    expect(node.querySelector('[title]')?.getAttribute('title')).toContain('End.');
  });

  it('shows the kind where there is no description', async () => {
    const { user } = canvas({ graph: one(null) });
    await near(user);
    expect(nodeOf('alone')).toHaveTextContent(t('workflowFlow.kind.notify'));
  });

  it('draws the nodes shorter when the whole flow is seen from afar, their names whole — S-104, S-105', async () => {
    canvas({ graph: GRAPH });
    await drawn();
    const node = nodeOf('second') as HTMLElement;
    expect(node.querySelector('[data-form]')?.getAttribute('data-form')).not.toBe('full');
    expect(node.getAttribute('aria-label')).toBe(
      t('workflowFlow.node.label', { name: 'second', kind: t('workflowFlow.kind.check') }),
    );
  });

  it('leaves and enters the nodes by their sides when the drawing flows right — S-22', async () => {
    canvas({ graph: { ...GRAPH, direction: 'right' } });
    await drawn();
    const handles = (nodeOf('first') as HTMLElement).querySelectorAll('.react-flow__handle');
    expect([...handles].map((handle) => handle.getAttribute('data-handlepos'))).toEqual([
      'left',
      'right',
    ]);
  });
});
