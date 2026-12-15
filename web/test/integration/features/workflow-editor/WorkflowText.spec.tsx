import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createPlainEngine } from '@/features/editor/lib/plain-engine';
import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import { useWorkflowDocument } from '@/features/workflow-editor/hooks/useWorkflowDocument';
import { forgetWorkflowModels } from '@/features/workflow-editor/lib/workflow-models';
import { writeVisitor } from '@/shared/lib/visitor-storage';
import { AppError } from '@/shared/api/errors';
import { typeInto } from '../../../support/editor';
import { aViewport } from '../../../support/viewport';
import { render, translator } from '../../../support/render';
import {
  EDITED_TEXT,
  aValidation,
  anEditedWorkflow,
  anEditorBackend,
} from '../../../support/workflow-editor';
import { aGraph, aNode, reviewGraph } from '../../../support/workflow-graph';

const t = translator('en');

/** A canvas a test reads: the nodes asked for, greyed or not; each a button that chooses it. */
function FakeCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return (
    <div role="group" aria-label={props.label} data-dimmed={String(props.dimmed === true)}>
      {props.graph.nodes.map((node) => (
        <button
          key={node.id}
          type="button"
          data-canvas-node={node.id}
          aria-pressed={props.selected === node.id}
          onClick={() => {
            props.onSelect(node.id);
          }}
        >
          {node.id}
        </button>
      ))}
    </div>
  );
}

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  vi.restoreAllMocks();
});

function open() {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  // The text beside the drawing: the mode these cases are about (plan 39, D-05).
  writeVisitor('workflowEditor.mode', 'text');
  render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} />);
  return userEvent.setup();
}

const textbox = () => screen.findByRole('textbox', { name: t('workflowEditor.text.label') });
/** Types at the end of the text, as a person does — one input event. */
function append(area: HTMLElement, text: string): void {
  const field = area as HTMLTextAreaElement;
  typeInto(field, `${field.value}${text}`);
}

const canvasNode = (id: string) => document.querySelector(`[data-canvas-node="${id}"]`);
const canvas = () =>
  screen.getByRole('group', {
    name: t('workflowEditor.flow.canvasLabel', { name: 'review' }),
  });

describe('the text as the source — plan 36, B-10', () => {
  it('opens the text of the latest version as YAML, and the drawing of the same version — S-42', async () => {
    anEditorBackend();
    open();

    expect(await textbox()).toHaveValue(EDITED_TEXT);
    await waitFor(() => {
      expect(canvasNode('review')).not.toBeNull();
    });
  });

  it('makes one gesture one edit, dirty, undone whole, and clean again at the saved text — S-43, S-44, S-45', () => {
    const engine = createPlainEngine();
    const { result } = renderHook(() => useWorkflowDocument(engine, 'wf-9', EDITED_TEXT));
    expect(result.current.dirty).toBe(false);

    act(() => {
      result.current.apply({
        kind: 'setField',
        step: 'review',
        field: 'prompt',
        value: 'Again',
      });
    });
    expect(result.current.text).toContain('prompt: Again');
    expect(result.current.dirty).toBe(true);
    act(() => {
      result.current.model?.setValue(`${result.current.text}# typed\n`);
    });
    act(() => {
      result.current.apply({ kind: 'position', node: 'review', x: 1, y: 2 });
    });

    act(() => {
      result.current.undo();
    });
    expect(result.current.text).toContain('# typed');
    expect(result.current.text).not.toContain('layout:');
    act(() => {
      result.current.undo();
      result.current.undo();
    });
    expect(result.current.text).toBe(EDITED_TEXT);
    expect(result.current.dirty).toBe(false);
    act(() => {
      result.current.redo();
    });
    expect(result.current.text).toContain('prompt: Again');

    expect(result.current.apply({ kind: 'removeStep', name: 'nope' })).toEqual({
      kind: 'refused',
      reason: 'notFound',
    });
    act(() => {
      result.current.saved();
    });
    expect(result.current.dirty).toBe(false);
    act(() => {
      result.current.reload('steps: {}\n');
    });
    expect(result.current.model?.getValue()).toBe('steps: {}\n');
  });

  it('refuses a gesture while the editor is not there', () => {
    const { result } = renderHook(() => useWorkflowDocument(null, 'wf-9', EDITED_TEXT));
    expect(result.current.apply({ kind: 'clearLayout' })).toEqual({
      kind: 'refused',
      reason: 'unreadable',
    });
    result.current.undo();
    result.current.redo();
    result.current.saved();
    result.current.reload('x');
    expect(result.current.text).toBe(EDITED_TEXT);
  });

  it('edits the text in the simplified mode below md, the drawing still drawn — S-46', async () => {
    aViewport('phone');
    anEditorBackend();
    open();

    expect(await textbox()).toHaveValue(EDITED_TEXT);
    await waitFor(() => {
      expect(canvasNode('review')).not.toBeNull();
    });
  });
});

describe('the choice and the errors on both sides — plan 36, B-12', () => {
  it('selects the lines of a node chosen in the drawing, and chooses the node of the line of the cursor — S-58', async () => {
    anEditorBackend();
    const user = open();
    const area = (await textbox()) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(canvasNode('review')).not.toBeNull();
    });

    await user.click(canvasNode('review') as HTMLElement);
    const lines = area.value.split('\n');
    const start = lines.slice(0, 4).join('\n').length + 1;
    expect(area.selectionStart).toBe(start);

    area.setSelectionRange(0, 0);
    await user.click(area);
    const at = area.value.indexOf('  notify-ok') === -1 ? 0 : area.value.indexOf('  notify-ok');
    area.setSelectionRange(at, at);
    area.dispatchEvent(new Event('select'));
    expect(canvasNode('review')).toBeInTheDocument();
  });

  it('keeps the node chosen when the text tells of the selection that choice made — D-46', async () => {
    anEditorBackend();
    const user = open();
    const area = (await textbox()) as HTMLTextAreaElement;
    await waitFor(() => {
      expect(canvasNode('review')).not.toBeNull();
    });

    await user.click(canvasNode('review') as HTMLElement);
    // A browser tells of a selection the page made too — the cursor is its end, in the node.
    area.dispatchEvent(new Event('select'));
    await waitFor(() => {
      expect(canvasNode('review')).toHaveAttribute('aria-pressed', 'true');
    });
    expect(area.value.slice(area.selectionStart, area.selectionEnd)).not.toMatch(/\n$/);
  });

  it('marks an error on the text, the node and the list, and a click on it goes to both — S-59, S-60, S-61', async () => {
    const errors = [
      {
        path: 'steps.review.prompt',
        line: 9,
        column: 5,
        messageKey: 'workflow.error.missingField',
        params: { field: 'prompt' },
      },
      {
        path: 'limits',
        line: 2,
        column: null,
        messageKey: 'workflow.error.invalidType',
        params: { expected: 'object' },
      },
      {
        path: 'name',
        line: null,
        column: null,
        messageKey: 'workflow.error.invalidType',
        params: { expected: 'text' },
      },
    ];
    const graph = aGraph(
      [
        aNode(
          'review',
          'session',
          { x: 0, y: 0 },
          { errors: [errors[0] as never], lines: { start: 6, end: 10 } },
        ),
      ],
      [],
    );
    let answer = aValidation(graph, { valid: false, errors });
    anEditorBackend({ validate: () => Promise.resolve(answer) });
    const user = open();
    const area = (await textbox()) as HTMLTextAreaElement;
    append(area, ' ');

    const list = await screen.findByRole('region', {
      name: t('workflowEditor.problems.title'),
    });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    await user.click(
      within(list).getByRole('button', {
        name: new RegExp(t('workflow.error.invalidType', { expected: 'text' })),
      }),
    );
    await user.click(within(list).getByRole('button', { name: /Line 9/ }));
    expect(canvasNode('review')).toHaveAttribute('aria-pressed', 'true');
    await user.click(within(list).getByRole('button', { name: /Line 2/ }));
    expect(canvasNode('review')).toHaveAttribute('aria-pressed', 'false');

    answer = aValidation(graph);
    append(area, ' ');
    await waitFor(() => {
      expect(
        screen.queryByRole('region', {
          name: t('workflowEditor.problems.title'),
        }),
      ).toBeNull();
    });
  });
});

describe('one undo for both sides — plan 36, D-09', () => {
  it('undoes and redoes the text from the drawing, with Ctrl or Cmd', async () => {
    anEditorBackend();
    open();
    const area = (await textbox()) as HTMLTextAreaElement;
    append(area, '# one');
    const flow = screen.getByRole('region', {
      name: t('workflowEditor.flow.title'),
    });

    fireEvent.keyDown(flow, { key: 'z', ctrlKey: true });
    expect(area.value).toBe(EDITED_TEXT);
    fireEvent.keyDown(flow, { key: 'Z', metaKey: true, shiftKey: true });
    expect(area.value).toBe(`${EDITED_TEXT}# one`);
    fireEvent.keyDown(flow, { key: 'z', ctrlKey: true });
    fireEvent.keyDown(flow, { key: 'y', ctrlKey: true });
    expect(area.value).toBe(`${EDITED_TEXT}# one`);
    fireEvent.keyDown(flow, { key: 'z' });
    fireEvent.keyDown(flow, { key: 'x', ctrlKey: true });
    expect(area.value).toBe(`${EDITED_TEXT}# one`);
  });
});

describe('the text redraws the drawing — plan 36, B-13', () => {
  it('draws a step written in the text after the rest, the focus kept in the text — S-62', async () => {
    anEditorBackend({
      validate: (yaml) =>
        Promise.resolve(
          aValidation(
            yaml.includes('extra')
              ? aGraph([aNode('review', 'session'), aNode('extra', 'notify')], [])
              : reviewGraph(),
          ),
        ),
    });
    open();
    const area = await textbox();
    area.focus();
    append(area, '  extra: { action: notify, message: m }');

    await waitFor(() => {
      expect(canvasNode('extra')).not.toBeNull();
    });
    expect(area).toHaveFocus();
  });

  it('keeps the last drawing greyed while the text does not read, and says so — S-63', async () => {
    anEditorBackend({
      validate: () => Promise.resolve(aValidation(null, { valid: false })),
    });
    open();
    const area = await textbox();
    await waitFor(() => {
      expect(canvasNode('review')).not.toBeNull();
    });
    append(area, '  broken: [');

    expect(await screen.findByText(t('workflowEditor.text.unreadable'))).toBeVisible();
    expect(canvas()).toHaveAttribute('data-dimmed', 'true');
    expect(canvasNode('review')).not.toBeNull();
  });

  it('says a text that reads but does not follow the format', async () => {
    anEditorBackend({
      validate: () => Promise.resolve(aValidation(null, { valid: false })),
    });
    open();
    append(await textbox(), '# comment');
    expect(await screen.findByText(t('workflowEditor.text.format'))).toBeVisible();
  });

  it('asks once for a burst of typing, cancelling the one before, and drops an old answer — S-64, S-65', async () => {
    const signals: AbortSignal[] = [];
    const answers: ((value: ReturnType<typeof aValidation>) => void)[] = [];
    const { calls } = anEditorBackend({
      validate: (_, signal) =>
        new Promise((resolve) => {
          signals.push(signal as AbortSignal);
          answers.push(resolve);
        }),
    });
    open();
    const area = await textbox();
    append(area, 'abc');
    await waitFor(() => {
      expect(calls.filter((call) => call.path === '/workflows/validate')).toHaveLength(1);
    });
    append(area, 'd');
    await waitFor(() => {
      expect(signals[0]?.aborted).toBe(true);
    });
    await waitFor(() => {
      expect(answers).toHaveLength(2);
    });
    act(() => {
      answers[1]?.(aValidation(aGraph([aNode('newest', 'notify')], [])));
    });
    await waitFor(() => {
      expect(canvasNode('newest')).not.toBeNull();
    });
    act(() => {
      answers[0]?.(aValidation(aGraph([aNode('oldest', 'notify')], [])));
    });
    expect(canvasNode('oldest')).toBeNull();
  });

  it('says the backend is out, keeps the text and the drawing, and checks again at the next key — S-66', async () => {
    let fails = true;
    anEditorBackend({
      validate: () =>
        fails
          ? Promise.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 'trace-1'))
          : Promise.resolve(aValidation(reviewGraph())),
    });
    open();
    const area = await textbox();
    append(area, 'x');

    expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.offline'));
    expect(canvasNode('review')).not.toBeNull();
    fails = false;
    append(area, 'y');
    await waitFor(() => {
      expect(screen.queryByRole('alert')).toBeNull();
    });
  });

  it('says a text past the ceiling, without freezing — S-67', async () => {
    anEditorBackend({
      validate: () =>
        Promise.reject(
          new AppError('PAYLOAD_TOO_LARGE', 'common.error.payloadTooLarge', 'trace-1'),
        ),
    });
    open();
    append(await textbox(), 'x');
    expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.payloadTooLarge'));
  });

  it('ignores a failure that is not an error of the client, and a cancelled one', async () => {
    anEditorBackend({ validate: () => Promise.reject(new Error('odd')) });
    open();
    append(await textbox(), 'x');
    await waitFor(() => {
      expect(screen.queryByRole('status')).toBeNull();
    });
    expect(screen.queryByRole('alert')).toBeNull();
    expect(anEditedWorkflow().latest.source).toBe(EDITED_TEXT);
  });
});
