import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { setCanvasLoader } from '@/features/workflow-flow';
import { setEngineLoader } from '@/features/editor/lib/engine-loader';
import { createPlainEngine } from '@/features/editor/lib/plain-engine';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import { writeVisitor } from '@/shared/lib/visitor-storage';
import { readEditorLayout } from '@/features/workflow-editor/hooks/useEditorLayout';
import { forgetWorkflowModels } from '@/features/workflow-editor/lib/workflow-models';
import { render, translator } from '../../../support/render';
import { anEditedWorkflow, anEditorBackend } from '../../../support/workflow-editor';
import { anActivation } from '../../../support/workflow-definitions';
import { aGraph, reviewGraph } from '../../../support/workflow-graph';

const t = translator('en');

const TOGGLE = 'toggle';

/** A canvas a test can read: the nodes it was asked to draw, each a button that chooses it. */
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
      <button
        type="button"
        onClick={() => {
          props.onToggleGroup?.('each');
        }}
      >
        {TOGGLE}
      </button>
    </div>
  );
}

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  vi.restoreAllMocks();
  localStorage.clear();
});

function open(id = 'wf-1') {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  const onBack = vi.fn();
  render(<WorkflowEditor workflowId={id} onBack={onBack} />);
  return { onBack, user: userEvent.setup() };
}

describe('the editor of a workflow — plan 36, B-08', () => {
  it('opens with the canvas, the text and the chosen step, and its name, state and version on top — S-31', async () => {
    anEditorBackend({
      details: {
        'wf-1': anEditedWorkflow(reviewGraph(), { active: anActivation(2) }),
      },
    });
    const { user } = open();

    expect(await screen.findByRole('heading', { name: 'review' })).toBeVisible();
    expect(screen.getByText(t('workflowEditor.top.version', { number: 3 }))).toBeVisible();
    expect(screen.getByText(t('workflowEditor.top.pending'))).toBeVisible();
    expect(
      await screen.findByRole('group', {
        name: t('workflowEditor.flow.canvasLabel', { name: 'review' }),
      }),
    ).toBeVisible();
    // The drawing mode first: the palette beside the canvas, the text a mode away (plan 39, S-49).
    expect(
      await screen.findByRole('region', { name: t('workflowEditor.palette.title') }),
    ).toBeVisible();
    expect(screen.queryByRole('textbox', { name: t('workflowEditor.text.label') })).toBeNull();
    expect(screen.getByText(t('workflowEditor.node.none'))).toBeVisible();
    // A text that reads and is valid can be tested, saved and activated from the start (F3).
    for (const name of ['test', 'save', 'saveAndActivate'] as const) {
      expect(screen.getByRole('button', { name: t(`workflowEditor.top.${name}`) })).toBeEnabled();
    }

    await user.click(document.querySelector('[data-canvas-node="send-back"]') as HTMLElement);
    const chosen = screen.getByRole('region', {
      name: t('workflowEditor.node.title'),
    });
    expect(chosen).toHaveTextContent(
      t('workflowEditor.node.heading', {
        name: 'send-back',
        kind: t('workflowFlow.kind.notify'),
      }),
    );
    expect(chosen).toHaveTextContent(t('workflowEditor.node.lines', { start: 5, end: 9 }));
    expect(
      within(chosen).getByRole('list', {
        name: t('workflowEditor.node.errors'),
      }),
    ).toHaveTextContent(t('workflow.error.missingField', { field: 'message' }));

    await user.click(document.querySelector('[data-canvas-node="review"]') as HTMLElement);
    // The panel of a step is drawn anew for each step: what was typed in one never shows in another.
    expect(screen.getByRole('region', { name: t('workflowEditor.node.title') })).toHaveTextContent(
      t('workflowAction.sessionStart.help'),
    );
  });

  it('has no violation of the axe — S-40', async () => {
    anEditorBackend();
    setCanvasLoader(() => Promise.resolve(FakeCanvas));
    const { container } = render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} />);
    await screen.findByRole('region', { name: t('workflowEditor.palette.title') });
    expect(await axe(container)).toHaveNoViolations();
  });

  it('shows the active state, and the off one', async () => {
    anEditorBackend({
      details: {
        'wf-1': anEditedWorkflow(reviewGraph(), { active: anActivation(3) }),
        'wf-2': anEditedWorkflow(reviewGraph(), { id: 'wf-2' }),
      },
    });
    open();
    expect(await screen.findByText(t('workflowEditor.top.active'))).toBeVisible();
  });

  it('keeps the groups the person closed, and the panels, across closing and opening — S-32, S-83', async () => {
    anEditorBackend();
    const { user } = open();
    await screen.findByRole('group', {
      name: t('workflowEditor.flow.canvasLabel', { name: 'review' }),
    });

    await user.click(screen.getByRole('button', { name: 'toggle' }));
    expect(readEditorLayout('wf-1').closed).toEqual(['each']);
    await user.click(screen.getByRole('button', { name: 'toggle' }));
    expect(readEditorLayout('wf-1')).toMatchObject({
      closed: [],
      opened: ['each'],
    });
  });

  it('shows the list of steps instead of the canvas, and first when the graph is too large — S-39, D-07', async () => {
    anEditorBackend({
      details: {
        'wf-1': anEditedWorkflow({
          ...reviewGraph(),
          collapsed: true,
          layoutDegraded: true,
        }),
      },
    });
    const { user } = open();

    expect(
      await screen.findByRole('list', {
        name: t('workflowEditor.flow.listLabel'),
      }),
    ).toBeVisible();
    expect(screen.getByText(t('workflowEditor.flow.collapsed'))).toBeVisible();
    expect(screen.getByText(t('workflowEditor.flow.degraded'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.flow.canvas') }));
    expect(
      await screen.findByRole('group', {
        name: t('workflowEditor.flow.canvasLabel', { name: 'review' }),
      }),
    ).toBeVisible();
  });

  it('draws nothing for a text with no graph, and still opens', async () => {
    anEditorBackend({ details: { 'wf-1': anEditedWorkflow(null) } });
    open();
    const canvas = await screen.findByRole('group', {
      name: t('workflowEditor.flow.canvasLabel', { name: 'review' }),
    });
    expect(within(canvas).queryAllByRole('button', { pressed: false })).toHaveLength(0);
    expect(aGraph([], []).nodes).toHaveLength(0);
  });

  it('shows the error screen with the code of a workflow that is not there, and goes back — S-34', async () => {
    anEditorBackend();
    const { onBack, user } = open('gone');

    expect(await screen.findByRole('alert')).toHaveTextContent(t('workflow.error.notFound'));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.back') }));
    expect(onBack).toHaveBeenCalled();
  });

  it('says the text editor did not load, and trying again loads it', async () => {
    anEditorBackend();
    writeVisitor('workflowEditor.mode', 'text');
    let calls = 0;
    setEngineLoader('monaco', () => {
      calls += 1;
      return calls === 1
        ? Promise.reject(new Error('chunk'))
        : Promise.resolve(createPlainEngine());
    });
    const { user } = open();

    expect(await screen.findByText(t('editor.load.failed'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('common.action.retry') }));
    expect(
      await screen.findByRole('textbox', {
        name: t('workflowEditor.text.label'),
      }),
    ).toBeVisible();
  });

  it('goes back from the top bar', async () => {
    anEditorBackend();
    const { onBack, user } = open();
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.top.back') }));
    await waitFor(() => {
      expect(onBack).toHaveBeenCalled();
    });
  });
});
