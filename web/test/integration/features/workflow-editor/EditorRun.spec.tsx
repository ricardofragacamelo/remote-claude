import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type {
  WorkflowDetailPayload,
  WorkflowDryRun,
  WorkflowStepStatsPayload,
} from '@remote-claude/contracts';

import { commandRegistry } from '@/features/commands';
import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import { useEditorRun } from '@/features/workflow-editor/hooks/useEditorRun';
import { useEstimate, useEstimatedPath } from '@/features/workflow-editor/hooks/useStepStats';
import { api } from '@/shared/api';
import { forgetWorkflowModels } from '@/features/workflow-editor/lib/workflow-models';
import { DEFAULTS } from '../../../support/claude-settings';
import { anEngineList } from '../../../support/engines';
import { providers, render, translator } from '../../../support/render';
import {
  aDetail,
  anActivation,
  anInput,
  aRefusal,
  aVersion,
} from '../../../support/workflow-definitions';
import {
  EDITED_TEXT,
  aValidation,
  anAction,
  anEditorBackend,
} from '../../../support/workflow-editor';
import type { EditorAnswer } from '../../../support/workflow-editor';
import { aGraph, aNode } from '../../../support/workflow-graph';
import { aRun, aRunStep } from '../../../support/workflow-runs';

const t = translator('en');

/** A canvas that says, by step, what the layer "where it fails most" marks on it. */
function FakeCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return (
    <div role="group" aria-label={props.label}>
      <p data-testid="failures">
        {[...(props.failures ?? new Map())].map(([id, mark]) => `${id}=${mark.band}`).join(',')}
      </p>
    </div>
  );
}

const GRAPH = aGraph(
  [aNode('review', 'session', { x: 0, y: 0 }, { action: 'session.start', capabilities: [] })],
  [],
);

const STATS: WorkflowStepStatsPayload = {
  runs: 4,
  costUnit: 'usd',
  steps: [
    {
      step: 'review',
      numbers: {
        runs: 4,
        failures: 3,
        avgDurationMs: 2_000,
        p90DurationMs: 3_000,
        avgCost: '0.100000000',
        costStdDev: '0.010000000',
        p90Cost: '0.200000000',
      },
      lastFailure: { code: 'sessionFailed', at: '2026-12-19T10:00:00.000Z' },
      agents: [],
    },
  ],
};

const WALKED: WorkflowDryRun = {
  status: 'finished',
  path: [
    {
      index: 0,
      step: 'review',
      action: 'session.start',
      loop: null,
      item: null,
      label: null,
      visit: 1,
      prompt: null,
      next: null,
      decidedBy: 'flow',
      errors: [],
      simulated: false,
      remediation: null,
    },
  ],
  pending: null,
  end: 'end',
  reason: null,
  edges: [],
  batches: [],
};

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  vi.restoreAllMocks();
});

/** What the backend of these specs answers past the editor's own: the history, the agents, a run. */
const answers: EditorAnswer = (verb, path) => {
  if (path.startsWith('/workflows/wf-1/step-stats')) {
    return Promise.resolve(STATS);
  }
  const fixed: Readonly<Record<string, unknown>> = {
    'post /workflows/wf-1/dry-run': WALKED,
    'post /workflows/wf-1/runs': { runId: 'run-9', held: false },
    'get /workflow-runs/run-9': aRun('run-9', {
      status: 'running',
      steps: [aRunStep(1, { step: 'review', status: 'running', finishedAt: null })],
    }),
    'get /engines': anEngineList(),
    'get /workflows/wf-1/versions/2': {
      ...aVersion(2, EDITED_TEXT.replace('Review it', 'Look')),
      graph: GRAPH,
    },
    'get /workflows/wf-1/versions/3': { ...aVersion(3, EDITED_TEXT), graph: GRAPH },
    'get /engines/claude/defaults': DEFAULTS,
    'get /engines/claude/models': { version: null, models: [], permissionModes: [] },
    'get /workflows/wf-1/activations': {
      activations: [
        {
          version: 3,
          activatedAt: '2026-12-18T10:00:00.000Z',
          deactivatedAt: null,
          reason: null,
        },
      ],
      active: 3,
      previous: 2,
    },
  };
  const found = fixed[`${verb} ${path}`];
  return found === undefined ? undefined : Promise.resolve(found);
};

function open(overrides: Partial<WorkflowDetailPayload> = { active: anActivation(3) }) {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  const workflow = aDetail(
    'wf-1',
    { ...aVersion(3, EDITED_TEXT), graph: GRAPH },
    { name: 'review', ...overrides },
  );
  const backend = anEditorBackend({
    details: { 'wf-1': workflow },
    actions: [anAction('session.start')],
    validate: () => Promise.resolve(aValidation(GRAPH)),
    answer: answers,
  });
  const onWatchSession = vi.fn();
  render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} onWatchSession={onWatchSession} />);
  return { ...backend, onWatchSession, user: userEvent.setup() };
}

const runButton = () => screen.findByRole('button', { name: t('workflowEditor.top.run') });

describe('"Run" from the editor — plan 42, B-15', () => {
  it('runs the active version through its form with the estimate, follows it, and goes back to editing — S-94…S-96, S-98, S-102, S-103', async () => {
    const { calls, user } = open();
    await user.click(await runButton());
    const form = await screen.findByRole('dialog', {
      name: t('workflow.run.title', { name: 'review' }),
    });
    expect(await within(form).findByRole('note')).toBeVisible();
    // Twice: one run (S-98).
    await user.dblClick(within(form).getByRole('button', { name: t('workflow.run.confirm') }));

    const mode = await screen.findByRole('region', { name: t('workflowEditor.runMode.title') });
    expect(calls.filter((call) => call.path === '/workflows/wf-1/runs')).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    // The run, its state coming in (S-95) — and no layer over it (S-102).
    await waitFor(() => {
      expect(mode.querySelector('[data-status="running"]')).not.toBeNull();
    });
    expect(screen.queryByRole('button', { name: t('workflowEditor.failures.toggle') })).toBeNull();
    await user.click(within(mode).getByRole('button', { name: t('workflowEditor.runMode.back') }));
    expect(screen.queryByRole('region', { name: t('workflowEditor.runMode.title') })).toBeNull();
    expect(
      await screen.findByRole('button', { name: t('workflowEditor.failures.toggle') }),
    ).toBeVisible();
  });

  it('is off with no version on, and says why — S-93', async () => {
    open({ active: null });
    const button = await runButton();
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute('title', t('workflowEditor.run.notActive'));
    expect(commandRegistry.command('workflowEditor.run')?.when?.()).toBe(false);
  });

  it('runs from the palette of the app when it can — S-150', async () => {
    open();
    expect(await runButton()).toBeEnabled();
    await act(async () => {
      await commandRegistry.command('workflowEditor.run')?.run();
    });
    expect(
      await screen.findByRole('dialog', { name: t('workflow.run.title', { name: 'review' }) }),
    ).toBeVisible();
    await userEvent.setup().click(screen.getByRole('button', { name: t('workflow.run.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks first to save, or to turn on the version on screen — S-93', () => {
    const workflow = aDetail('wf-1', aVersion(3, EDITED_TEXT), { active: anActivation(2) });
    const { result, rerender } = renderHook(
      ({ dirty, base }: { dirty: boolean; base: number }) => useEditorRun(workflow, dirty, base),
      { initialProps: { dirty: true, base: 3 } },
    );
    expect(result.current.blocked).toBe(t('workflowEditor.run.unsaved'));
    rerender({ dirty: false, base: 3 });
    expect(result.current.blocked).toBe(t('workflowEditor.run.notActiveVersion'));
    rerender({ dirty: false, base: 2 });
    expect(result.current.blocked).toBeNull();
  });

  it('asks the inputs of the workflow in its form — S-97', async () => {
    const { user } = open({
      active: anActivation(3),
      outline: {
        trigger: 'manual',
        steps: [],
        inputs: [anInput('topic', 'text', { mandatory: true })],
      } as unknown as WorkflowDetailPayload['outline'],
    });
    await user.click(await runButton());
    expect(await screen.findByLabelText(/topic/i)).toBeVisible();
  });
});

describe('"Back to the previous version" in the bar — plan 42, B-21', () => {
  it('opens the review of the activation of the previous version — S-116', async () => {
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.history.back', { version: 2 }) }),
    );
    const review = await screen.findByRole('dialog');
    await user.click(
      await within(review).findByRole('tab', { name: t('workflow.activation.drawingTab') }),
    );
    expect(
      await within(review).findByRole('group', {
        name: t('workflowEditor.compare.canvas', { name: 'review' }),
      }),
    ).toBeVisible();
  });
});

describe('going back while another tab turned a version on — plan 42, B-21', () => {
  it('says the refusal of the server in the review, and stays open — S-118', async () => {
    const { user } = open();
    const backend = vi.mocked(api.post).getMockImplementation();
    vi.mocked(api.post).mockImplementation(((path: string, body: never, options: never) =>
      path === '/workflows/wf-1/activation'
        ? Promise.reject(
            aRefusal('WORKFLOW_STALE', 'workflow.error.activationStale', { version: 2 }),
          )
        : backend?.(path, body, options)) as never);
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.history.back', { version: 2 }) }),
    );
    const review = await screen.findByRole('dialog');
    await user.click(
      await within(review).findByRole('button', {
        name: t('workflow.activation.confirm', { version: 2 }),
      }),
    );
    expect(await within(review).findByRole('alert')).toHaveTextContent(
      t('workflow.error.activationStale', { version: 2 }),
    );
    expect(screen.getByRole('dialog')).toBeVisible();
  });
});

describe('the layer "where it fails most" — plan 42, B-16', () => {
  it('reads the history only when turned on, and marks each step by its band — S-99, S-101', async () => {
    const { calls, user } = open();
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.failures.toggle') }),
    );
    await waitFor(() => {
      expect(screen.getByTestId('failures')).toHaveTextContent('review=high');
    });
    expect(
      calls.filter((call) => call.path.startsWith('/workflows/wf-1/step-stats?')).length,
    ).toBeGreaterThan(0);
    await user.selectOptions(screen.getByLabelText(t('workflowEditor.failures.version')), 'active');
    await waitFor(() => {
      expect(calls.some((call) => call.path.includes('version=active'))).toBe(true);
    });
  });
});

describe('the tab of permissions in the editor — plan 42, B-18', () => {
  it('lists the session with the agent it gets, and leads a line to the text — S-107, S-108', async () => {
    const { user } = open();
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.tab.permissions') }),
    );
    const agent = await screen.findByRole('button', {
      name: new RegExp(t('workflowEditor.permissions.session', { step: 'review' })),
    });
    await waitFor(() => {
      expect(agent).toHaveTextContent('Claude');
    });
    await user.click(agent);
    expect(screen.getByRole('button', { name: t('workflowEditor.top.modeText') })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });
});

describe('the estimate of a run, by the hooks — plan 42, B-17', () => {
  const directory = {
    fallbackEngine: 'claude',
    nameOf: () => 'Claude',
    defaultsOf: () => null,
  };

  it('counts apart the steps with no history for their agent, and has none with an empty history — S-104, S-105', async () => {
    vi.spyOn(api, 'get')
      .mockResolvedValueOnce(STATS)
      .mockResolvedValueOnce({ ...STATS, runs: 0 });
    const counted = renderHook(
      () => useEstimate('wf-1', EDITED_TEXT, ['review', 'tell'], directory),
      {
        wrapper: providers('en'),
      },
    );
    await waitFor(() => {
      expect(counted.result.current).toMatchObject({
        kind: 'range',
        estimate: { missing: 2, counted: 0 },
      });
    });
    const empty = renderHook(() => useEstimate('wf-2', EDITED_TEXT, ['review'], directory), {
      wrapper: providers('en'),
    });
    await waitFor(() => {
      expect(empty.result.current).toEqual({ kind: 'none' });
    });
  });

  it('takes no way when the test of the way is refused', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(new Error('refused'));
    const { result } = renderHook(() => useEstimatedPath('wf-1', EDITED_TEXT, {}), {
      wrapper: providers('en'),
    });
    expect(result.current).toBeNull();
    await waitFor(() => {
      expect(result.current).toEqual([]);
    });
  });
});
