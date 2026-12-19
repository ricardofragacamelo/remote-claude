import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowRun, WorkflowRunFlowPayload } from '@remote-claude/contracts';

import { RunPanel } from '@/features/workflow';
import type { EditAndResume, RunPlace } from '@/features/workflow';
import { RUN_GRAPH_SETTLE_MS, setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { render, translator } from '../../../support/render';
import {
  aBatch,
  aHandoff,
  aHeldReply,
  aRefusal,
  aRun,
  aRunsBackend,
  aRunStep,
  aStepError,
  aStepSession,
  aWorkflowWatch,
  RUN_FOLDER,
} from '../../../support/workflow-runs';
import { aRunFlow } from '../../../support/workflow-graph';

const t = translator('en');
const RUN = 'run-1';

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

/** The words of a node of the fake canvas: its id and its state. */
function nodeWords(props: WorkflowGraphViewProps, id: string): string {
  return `${id} · ${props.states?.get(id)?.state ?? 'none'}`;
}

/** The edges walked, as one line. */
function walkedWords(props: WorkflowGraphViewProps): string {
  return [...(props.walked ?? new Map<string, number>())]
    .map(([edge, n]) => `${edge}=${String(n)}`)
    .join(',');
}

/** A canvas a test reads: each node a button with its state, the edges walked and where it is. */
function FakeCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return (
    <div role="group" aria-label={props.label}>
      {props.graph.nodes.map((node) => (
        <button
          key={node.id}
          type="button"
          aria-pressed={props.selected === node.id}
          onClick={() => {
            props.onSelect(node.id);
          }}
        >
          {nodeWords(props, node.id)}
        </button>
      ))}
      <p data-testid="walked">{walkedWords(props)}</p>
      <p data-testid="here">{props.current ?? ''}</p>
    </div>
  );
}

let live: LiveSocket;

beforeEach(() => {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  live = aLiveSocket();
  live.connect();
});

afterEach(() => {
  live.close();
  setCanvasLoader();
  vi.restoreAllMocks();
});

/** A run of two steps: `review` done, `tell` running. */
function twoSteps(overrides: Partial<WorkflowRun> = {}): WorkflowRun {
  return aRun(RUN, {
    workflow: { id: 'wf-review', name: 'Review', version: 2, hash: 'sha256:x' },
    steps: [
      aRunStep(1, { step: 'review', status: 'succeeded', cost: '0.40', prompt: 'Review spec.md' }),
      aRunStep(2, { step: 'tell', status: 'running' }),
    ],
    ...overrides,
  });
}

function mount(
  run: WorkflowRun,
  graph: (item: number | null) => WorkflowRunFlowPayload | ReturnType<typeof aRefusal> = () =>
    aRunFlow(),
  props: {
    place?: RunPlace;
    onPlace?(place: RunPlace): void;
    onEditAndResume?(request: EditAndResume): void;
  } = {},
) {
  const backend = aRunsBackend({ open: { [RUN]: run }, graph: (_, item) => graph(item) });
  render(<RunPanel runId={RUN} onWatchSession={vi.fn()} place={{ tab: 'flow' }} {...props} />);
  return {
    backend,
    graphReads: () =>
      backend.get.mock.calls.map(([path]) => path).filter((path) => path.includes('/graph')),
  };
}

const node = (name: RegExp) => screen.findByRole('button', { name });

describe('the flow of a run — plan 36, B-23', () => {
  it('draws the version that ran, each node in its state, the edges walked, where it is and the legend — S-115', async () => {
    mount(twoSteps());
    expect(await node(/^review · done$/)).toBeVisible();
    expect(screen.getByRole('button', { name: /^tell · running$/ })).toBeVisible();
    expect(screen.getByTestId('walked')).toHaveTextContent(
      '$trigger>review:next=1,review>tell:next=1',
    );
    expect(screen.getByTestId('here')).toHaveTextContent('tell');
    expect(screen.getByText(t('workflow.flow.version', { version: 2 }))).toBeVisible();
    expect(
      screen.getByRole('group', { name: t('workflow.flow.label', { name: 'Review', version: 2 }) }),
    ).toBeVisible();
    expect(screen.getAllByText(t('workflowFlow.state.done')).length).toBeGreaterThan(0);
  });

  it('reads the graph again when a step moves, once for a burst, the drawing kept meanwhile — S-116, S-117', async () => {
    let status: 'running' | 'done' = 'running';
    const { graphReads } = mount(twoSteps(), () =>
      aRunFlow({
        states: aRunFlow().states.map((state) =>
          state.node === 'tell' ? { ...state, state: status } : state,
        ),
      }),
    );
    const watch = aWorkflowWatch(live);
    expect(await node(/^tell · running$/)).toBeVisible();
    await waitFor(() => {
      expect(watch.asked()).toBe(true);
    });
    await watch.watching();

    status = 'done';
    watch.stepUpdated(RUN, aRunStep(2, { step: 'tell', status: 'succeeded' }));
    watch.stepUpdated(RUN, aRunStep(3, { step: 'tell', status: 'running' }));
    watch.stepUpdated(RUN, aRunStep(3, { step: 'tell', status: 'succeeded' }));
    expect(screen.getByRole('button', { name: /^tell · running$/ })).toBeVisible();
    expect(await node(/^tell · done$/)).toBeVisible();
    await new Promise((resolve) => setTimeout(resolve, RUN_GRAPH_SETTLE_MS * 2));
    // The first read, the one the opening of the watch asks for (plan 37, D-64), and one for the burst.
    expect(graphReads()).toHaveLength(3);
  });

  it('draws the batch chosen in the selector, and keeps it in the address — S-118', async () => {
    const onPlace = vi.fn();
    const items = [
      { loop: 'each', index: 0, label: 'models', status: 'done' as const },
      { loop: 'each', index: 1, label: 'routes', status: 'running' as const },
    ];
    const { graphReads } = mount(
      twoSteps({ items: [aBatch(0), aBatch(1)] }),
      (item) => aRunFlow({ items, item: item ?? 1, current: item === 0 ? null : 'tell' }),
      { onPlace },
    );
    const select = await screen.findByLabelText(t('workflow.flow.batch'));
    expect(select).toHaveValue('1');
    await userEvent.setup().selectOptions(select, '0');
    await waitFor(() => {
      expect(graphReads()).toContain('/workflow-runs/run-1/graph?item=0');
    });
    expect(onPlace).toHaveBeenLastCalledWith({ tab: 'flow', item: 0 });
    await waitFor(() => {
      expect(screen.getByTestId('here')).toHaveTextContent('');
    });
  });

  it('shows the list first past the ceiling, and either view on asking', async () => {
    mount(twoSteps(), () => aRunFlow({ graph: { ...aRunFlow().graph, collapsed: true } }));
    const list = await screen.findByRole('list', { name: t('workflow.flow.listLabel') });
    expect(within(list).getAllByRole('button').length).toBe(4);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: t('workflow.flow.canvas') }));
    expect(await node(/^review · done$/)).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflow.flow.list') }));
    expect(screen.getByRole('list', { name: t('workflow.flow.listLabel') })).toBeVisible();
  });

  it('says a run the retention took, in place of an empty drawing — S-132', async () => {
    mount(twoSteps(), () => aRefusal('WORKFLOW_RUN_NOT_FOUND', 'workflow.error.runNotFound'));
    expect(await screen.findByText(t('workflow.error.runNotFound'))).toBeVisible();
  });
});

describe('the node chosen — plan 36, B-24', () => {
  it('opens its executions as the record has them: when, how long, the cost and the prompt — S-121', async () => {
    const onPlace = vi.fn();
    mount(twoSteps(), undefined, { onPlace });
    await userEvent.setup().click(await node(/^review · done$/));
    const panel = screen.getByRole('region', { name: t('workflow.flow.node', { step: 'review' }) });
    expect(within(panel).getByText('Review spec.md')).toBeVisible();
    expect(within(panel).getByText(t('workflow.flow.cost', { cost: '0.40' }))).toBeVisible();
    expect(onPlace).toHaveBeenLastCalledWith({ tab: 'flow', node: 'review' });
  });

  it('opens at the node and the batch of the address — S-126', async () => {
    const items = [{ loop: 'each', index: 3, label: null, status: 'running' as const }];
    const { graphReads } = mount(
      twoSteps({ items: [aBatch(3)] }),
      (item) => aRunFlow({ items, item }),
      {
        place: { tab: 'flow', node: 'tell', item: 3 },
      },
    );
    expect(
      await screen.findByRole('region', { name: t('workflow.flow.node', { step: 'tell' }) }),
    ).toBeVisible();
    expect(graphReads()[0]).toBe('/workflow-runs/run-1/graph?item=3');
    expect(screen.getByRole('button', { name: /^tell · running$/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('says a node that did not run, and asks to choose one before', async () => {
    mount(twoSteps());
    expect(await screen.findByText(t('workflow.flow.choose'))).toBeVisible();
    await userEvent.setup().click(await node(/^\$end · notRun$/));
    expect(screen.getByText(t('workflow.flow.notRun'))).toBeVisible();
  });

  it('offers only the remediations the server lists, one request while it flies — S-122, S-125', async () => {
    const failed = twoSteps({
      status: 'failed',
      steps: [
        aRunStep(1, {
          step: 'review',
          status: 'failed',
          error: aStepError({ remediations: ['retry', 'stop'] }),
        }),
      ],
    });
    const { backend } = mount(failed, () =>
      aRunFlow({
        errors: [{ seq: 1, node: 'review', item: null, remediations: ['retry', 'stop'] }],
      }),
    );
    const held = aHeldReply();
    backend.respond(held.reply);
    const user = userEvent.setup();
    await user.click(await node(/^review · done$/));
    const offered = screen.getByRole('group', { name: t('workflow.panel.remediations') });
    expect(
      within(offered)
        .getAllByRole('button')
        .map((button) => button.textContent),
    ).toEqual([t('workflow.remediation.retry'), t('workflow.remediation.stop')]);
    const retry = within(offered).getByRole('button', { name: t('workflow.remediation.retry') });
    await user.click(retry);
    await user.click(retry);
    expect(retry).toBeDisabled();
    expect(backend.posts.filter((post) => post.path.endsWith('/remediations'))).toHaveLength(1);
    expect(backend.posts[0]?.body).toMatchObject({ error: 1, action: 'retry' });
    held.release();
  });

  it('resumes from the node chosen and the batch drawn when the server offers it — S-123', async () => {
    const failed = twoSteps({
      status: 'failed',
      items: [aBatch(1)],
      steps: [
        aRunStep(1, {
          step: 'review',
          status: 'failed',
          error: aStepError({ remediations: ['resumeFrom', 'stop'] }),
        }),
      ],
    });
    const items = [{ loop: 'each', index: 1, label: 'routes', status: 'failed' as const }];
    const { backend } = mount(failed, () =>
      aRunFlow({
        items,
        item: 1,
        errors: [{ seq: 1, node: 'review', item: null, remediations: ['resumeFrom', 'stop'] }],
      }),
    );
    const user = userEvent.setup();
    await user.click(await node(/^tell · running$/));
    await user.click(screen.getByRole('button', { name: t('workflow.flow.resumeHere') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 1,
        action: 'resumeFrom',
        step: 'tell',
        item: 1,
      });
    });
    await user.click(screen.getByRole('button', { name: /^review · done$/ }));
    await user.click(screen.getByRole('button', { name: t('workflow.remediation.resumeFrom') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 1,
        action: 'resumeFrom',
        step: 'review',
        item: 1,
      });
    });
  });

  it('draws an imported run frozen, with no remediation and no "resume from here" — S-130', async () => {
    const imported = twoSteps({
      origin: 'imported',
      status: 'failed',
      workflow: { id: null, name: 'Review', version: 1, hash: 'sha256:x' },
      steps: [
        aRunStep(1, {
          step: 'review',
          status: 'failed',
          error: aStepError({ remediations: ['resumeFrom'] }),
        }),
      ],
    });
    mount(imported, () =>
      aRunFlow({
        imported: true,
        workflowId: null,
        errors: [{ seq: 1, node: 'review', item: null, remediations: ['resumeFrom'] }],
      }),
    );
    await userEvent.setup().click(await node(/^review · done$/));
    expect(screen.getByText(t('workflow.flow.imported'))).toBeVisible();
    expect(screen.queryByRole('group', { name: t('workflow.panel.remediations') })).toBeNull();
    expect(screen.queryByRole('button', { name: t('workflow.flow.resumeHere') })).toBeNull();
  });
});

describe('edit and resume — plan 36, B-25', () => {
  const failed = () =>
    twoSteps({
      status: 'failed',
      steps: [
        aRunStep(1, {
          step: 'review',
          status: 'failed',
          error: aStepError({ kind: 'definitionChanged', remediations: ['editAndResume', 'stop'] }),
        }),
      ],
    });

  it('opens the editor on the version that ran, from the flow and from the errors — S-127', async () => {
    const onEditAndResume = vi.fn();
    mount(
      failed(),
      () =>
        aRunFlow({
          errors: [{ seq: 1, node: 'review', item: null, remediations: ['editAndResume', 'stop'] }],
        }),
      {
        onEditAndResume,
      },
    );
    const user = userEvent.setup();
    await user.click(await node(/^review · done$/));
    await user.click(screen.getByRole('button', { name: t('workflow.remediation.editAndResume') }));
    expect(onEditAndResume).toHaveBeenCalledWith({
      runId: RUN,
      workflowId: 'wf-review',
      version: 2,
      error: 1,
      step: 'review',
      item: null,
    });
    await user.click(screen.getByRole('tab', { name: t('workflow.panel.errors') }));
    await user.click(screen.getByRole('button', { name: t('workflow.flow.see') }));
    expect(
      await screen.findByRole('region', { name: t('workflow.flow.node', { step: 'review' }) }),
    ).toBeVisible();
  });

  it('asks the step to resume from, back with the version saved, and sends editAndResume — S-127', async () => {
    const { backend } = mount(failed(), undefined, {
      place: { tab: 'flow', resume: { error: 1, version: 3 } },
    });
    const ask = await screen.findByRole('dialog', {
      name: t('workflow.resumeEdit.title', { version: 3 }),
    });
    await userEvent
      .setup()
      .click(within(ask).getByRole('button', { name: t('workflow.resumeEdit.apply') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 1,
        action: 'editAndResume',
        version: 3,
        step: 'review',
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('keeps the error as it was when the person does not resume — S-128', async () => {
    const { backend } = mount(failed(), undefined, {
      place: { tab: 'errors', resume: { error: 1, version: 3 } },
    });
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: t('workflow.resumeEdit.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(backend.posts).toEqual([]);
    expect(
      screen.getByRole('button', { name: t('workflow.remediation.editAndResume') }),
    ).toBeEnabled();
  });
});

describe('the executions of a node, in a batch — plan 36, B-24', () => {
  it('lists those of the batch drawn and those outside any, with the note, the verification and the conversation', async () => {
    const run = twoSteps({
      origin: 'imported',
      items: [aBatch(0), aBatch(1)],
      steps: [
        aRunStep(1, { step: 'tell', item: { index: 0, value: 'a' }, prompt: 'first batch' }),
        aRunStep(2, {
          step: 'tell',
          item: { index: 1, value: 'b' },
          startedAt: null,
          prompt: 'second batch',
          handoff: aHandoff({ summary: 'routes moved' }),
          verification: { passed: true, exitCode: 0, summary: '112 passed' },
          session: {
            ...aStepSession('ses-9'),
            conversation: { engine: 'claude', id: 'conv-9' },
            available: true,
          },
        }),
        aRunStep(3, { step: 'tell', prompt: 'outside' }),
      ],
    });
    const items = [
      { loop: 'each', index: 0, label: null, status: 'done' as const },
      { loop: 'each', index: 1, label: null, status: 'running' as const },
    ];
    const onOpenConversation = vi.fn();
    aRunsBackend({
      open: { [RUN]: run },
      graph: () => aRunFlow({ items, item: 1, imported: true }),
    });
    render(
      <RunPanel
        runId={RUN}
        onWatchSession={vi.fn()}
        onOpenConversation={onOpenConversation}
        place={{ tab: 'flow', node: 'tell' }}
      />,
    );
    const panel = await screen.findByRole('region', {
      name: t('workflow.flow.node', { step: 'tell' }),
    });
    expect(within(panel).queryByText('first batch')).toBeNull();
    expect(within(panel).getByText('outside')).toBeInTheDocument();
    expect(within(panel).getByText('routes moved')).toBeInTheDocument();
    expect(within(panel).getByText('112 passed')).toBeInTheDocument();
    expect(within(panel).getByText(new RegExp(t('workflow.flow.notStarted')))).toBeInTheDocument();
    await userEvent
      .setup()
      .click(
        within(panel).getByRole('button', { name: t('workflow.runImported.openConversation') }),
      );
    expect(onOpenConversation).toHaveBeenCalledWith({ folder: RUN_FOLDER, id: 'conv-9' });
  });

  it('resumes from a node with no batch, and asks nothing of a drawing that offers no resume', async () => {
    const failed = twoSteps({
      status: 'failed',
      steps: [
        aRunStep(1, {
          step: 'review',
          status: 'failed',
          error: aStepError({ remediations: ['resumeFrom'] }),
        }),
      ],
    });
    let offered = true;
    const { backend } = mount(failed, () =>
      aRunFlow({
        errors: offered
          ? [{ seq: 1, node: 'review', item: null, remediations: ['resumeFrom'] }]
          : [],
      }),
    );
    const user = userEvent.setup();
    await user.click(await node(/^review · done$/));
    await user.click(screen.getByRole('button', { name: t('workflow.flow.resumeHere') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 1,
        action: 'resumeFrom',
        step: 'review',
      });
    });

    offered = false;
    await user.click(screen.getByRole('button', { name: t('workflow.flow.list') }));
    await user.click(screen.getByRole('button', { name: t('workflow.flow.canvas') }));
    expect(backend.posts).toHaveLength(1);
  });
});

describe('back from the editor — plan 36, B-25', () => {
  it('begins at the batch of the step that failed, and sends the batch chosen', async () => {
    const run = twoSteps({
      status: 'failed',
      items: [aBatch(0), aBatch(1)],
      steps: [
        aRunStep(1, {
          step: 'review',
          status: 'failed',
          item: { index: 1, value: 'b' },
          error: aStepError({ remediations: ['editAndResume'] }),
        }),
      ],
    });
    const { backend } = mount(run, undefined, {
      place: { tab: 'flow', resume: { error: 1, version: 3 } },
    });
    const ask = await screen.findByRole('dialog');
    const batch = within(ask).getByLabelText(t('workflow.resume.batch'));
    expect(batch).toHaveValue('1');
    const user = userEvent.setup();
    await user.selectOptions(batch, '0');
    await user.click(within(ask).getByRole('button', { name: t('workflow.resumeEdit.apply') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 1,
        action: 'editAndResume',
        version: 3,
        step: 'review',
        item: 0,
      });
    });
  });

  it('begins at the first step when the error is not in the record, and offers nothing without steps', async () => {
    mount(twoSteps({ status: 'failed' }), undefined, {
      place: { tab: 'flow', resume: { error: 9, version: 3 } },
    });
    const ask = await screen.findByRole('dialog');
    expect(within(ask).getByLabelText(t('workflow.resume.step'))).toHaveValue('review');
  });

  it('offers nothing to apply for a run with no step', async () => {
    mount(twoSteps({ status: 'failed', steps: [] }), undefined, {
      place: { tab: 'flow', resume: { error: 9, version: 3 } },
    });
    const ask = await screen.findByRole('dialog');
    expect(
      within(ask).getByRole('button', { name: t('workflow.resumeEdit.apply') }),
    ).toBeDisabled();
  });
});
