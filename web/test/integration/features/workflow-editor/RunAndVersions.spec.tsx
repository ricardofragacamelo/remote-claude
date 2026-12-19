import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowActivationListPayload, WorkflowVersionHead } from '@remote-claude/contracts';

import { ActivationDialog, RunGantt } from '@/features/workflow';
import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { CostEstimate } from '@/features/workflow-editor/components/CostEstimate';
import { FailureLayerControls } from '@/features/workflow-editor/components/FailureLayerControls';
import { PermissionsPanel } from '@/features/workflow-editor/components/PermissionsPanel';
import { VersionHistory } from '@/features/workflow-editor/components/VersionHistory';
import type { FailureLayer } from '@/features/workflow-editor/hooks/useFailureLayer';
import { render, translator } from '../../../support/render';
import {
  aDetail,
  aVersion,
  anActivation,
  aWorkflowsBackend,
  PLAIN_TEXT,
  SENSITIVE_TEXT,
} from '../../../support/workflow-definitions';
import { aRun, aRunStep } from '../../../support/workflow-runs';

vi.mock('@/features/editor', async () => (await import('../../../support/editor-fake')).editorFake);

const t = translator('en');

/** What a fake drawing of a change says: the two versions it compares. */
const drawnOf = (before: number, after: number) => `drawn ${String(before)} to ${String(after)}`;

/** A canvas whose one button chooses a step, as a click on a node does. */
function PickingCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  return (
    <button
      type="button"
      onClick={() => {
        props.onSelect('plan');
      }}
    >
      {props.label}
    </button>
  );
}

afterEach(() => {
  setCanvasLoader();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('the drawing in the review of an activation — plan 42, B-20', () => {
  it('opens on the diff against the active version, with the drawing in a tab — S-114', async () => {
    aWorkflowsBackend({
      details: {
        'wf-1': aDetail('wf-1', aVersion(2, SENSITIVE_TEXT), { active: anActivation(1) }),
      },
      versions: { 'wf-1@1': aVersion(1, PLAIN_TEXT) },
    });
    const drawing = vi.fn(({ before, after }: { before: number; after: number }) => (
      <p>{drawnOf(before, after)}</p>
    ));
    render(<ActivationDialog workflowId="wf-1" drawing={drawing} onClose={vi.fn()} />);
    const user = userEvent.setup();

    expect(await screen.findByLabelText(t('workflow.activation.activeSide'))).toBeVisible();
    await user.click(screen.getByRole('tab', { name: t('workflow.activation.drawingTab') }));
    expect(screen.getByText('drawn 1 to 2')).toBeVisible();
  });

  it('shows the whole text of a first activation, with no drawing — S-115', async () => {
    aWorkflowsBackend({ details: { 'wf-1': aDetail('wf-1', aVersion(1, PLAIN_TEXT)) } });
    const drawing = vi.fn(() => <p>{drawnOf(0, 1)}</p>);
    render(<ActivationDialog workflowId="wf-1" drawing={drawing} onClose={vi.fn()} />);

    const lines = PLAIN_TEXT.trimEnd().split('\n').length;
    await userEvent
      .setup()
      .click(await screen.findByText(t('workflow.activation.fullText', { lines })));
    expect(screen.getByLabelText(t('workflow.activation.text'))).toBeVisible();
    expect(screen.queryByRole('tab')).toBeNull();
    expect(drawing).not.toHaveBeenCalled();
  });
});

const head = (number: number): WorkflowVersionHead => ({
  ...aVersion(number, PLAIN_TEXT).head,
  runs: number,
});

const ACTIVATIONS: WorkflowActivationListPayload = {
  activations: [
    { version: 3, activatedAt: '2026-12-18T10:00:00.000Z', deactivatedAt: null, reason: null },
    {
      version: 2,
      activatedAt: '2026-12-10T10:00:00.000Z',
      deactivatedAt: '2026-12-18T10:00:00.000Z',
      reason: 'replaced',
    },
  ],
  active: 3,
  previous: 2,
};

function versions(answers: Readonly<Record<string, () => Promise<unknown>>> = {}) {
  const backend = aWorkflowsBackend({
    versions: {
      'wf-1@1': aVersion(1, PLAIN_TEXT),
      'wf-1@2': aVersion(2, PLAIN_TEXT),
      'wf-1@3': aVersion(3, SENSITIVE_TEXT),
    },
  });
  backend.answer('get', '/workflows/wf-1/versions', () =>
    Promise.resolve({ items: [head(3), head(2), head(1)], activeVersion: 3 }),
  );
  backend.answer('get', '/workflows/wf-1/activations', () => Promise.resolve(ACTIVATIONS));
  for (const [path, reply] of Object.entries(answers)) {
    backend.answer('get', path, reply);
  }
  const onActivate = vi.fn();
  render(
    <VersionHistory workflowId="wf-1" name="flow" onActivate={onActivate} onRestored={vi.fn()} />,
  );
  return { onActivate, user: userEvent.setup() };
}

describe('the versions: compare, back to the previous, when each was on — plan 42, B-19, B-21', () => {
  it('goes back to the previous through its review, and says when each version was on — S-116, S-117, S-119', async () => {
    const { onActivate, user } = versions();
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.history.back', { version: 2 }) }),
    );
    expect(onActivate).toHaveBeenCalledWith(2);
    const day = (at: string) => new Date(at).toLocaleDateString('en');
    expect(
      screen.getByText(
        t('workflowEditor.history.onSince', { from: day('2026-12-18T10:00:00.000Z') }),
      ),
    ).toBeVisible();
    expect(
      screen.getByText(
        t('workflowEditor.history.wasOn', {
          from: day('2026-12-10T10:00:00.000Z'),
          to: day('2026-12-18T10:00:00.000Z'),
          count: 1,
        }),
      ),
    ).toBeVisible();
  });

  it('compares two versions in text and drawing — S-111', async () => {
    const { user } = versions();
    await user.click(
      await screen.findByLabelText(t('workflowEditor.history.compare', { number: 1 })),
    );
    await user.click(screen.getByLabelText(t('workflowEditor.history.compare', { number: 3 })));
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.compare.action', { older: 1, newer: 3 }),
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: t('workflowEditor.compare.title', { older: 1, newer: 3 }),
    });
    expect(
      await within(dialog).findByLabelText(t('workflowEditor.compare.version', { version: 1 })),
    ).toBeVisible();
    setCanvasLoader(() => Promise.resolve(PickingCanvas));
    await user.click(
      within(dialog).getByRole('tab', { name: t('workflowEditor.compare.drawing') }),
    );
    // Choosing a step of the comparison changes nothing: it is read, never edited.
    await user.click(
      await within(dialog).findByRole('button', {
        name: t('workflowEditor.compare.canvas', { name: 'flow' }),
      }),
    );
    await user.click(
      within(dialog).getByRole('button', { name: t('workflowEditor.compare.close') }),
    );
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('says two versions that say the same, and a version it could not read — S-112, S-113', async () => {
    const { user } = versions();
    await user.click(
      await screen.findByLabelText(t('workflowEditor.history.compare', { number: 1 })),
    );
    await user.click(screen.getByLabelText(t('workflowEditor.history.compare', { number: 2 })));
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.compare.action', { older: 1, newer: 2 }),
      }),
    );
    expect(await screen.findByText(t('workflowEditor.compare.same'))).toBeVisible();
  });

  it('says a side of the comparison could not be read — S-113', async () => {
    const { user } = versions({
      '/workflows/wf-1/versions/1': () => Promise.reject(new Error('gone')),
    });
    await user.click(
      await screen.findByLabelText(t('workflowEditor.history.compare', { number: 1 })),
    );
    await user.click(screen.getByLabelText(t('workflowEditor.history.compare', { number: 3 })));
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.compare.action', { older: 1, newer: 3 }),
      }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: t('workflowEditor.compare.title', { older: 1, newer: 3 }),
    });
    expect(await within(dialog).findByRole('alert')).toBeVisible();
    expect(within(dialog).queryByRole('tab')).toBeNull();
  });
});

describe('the timeline of a run — plan 42, B-22', () => {
  const at = (seconds: number) => new Date(Date.UTC(2026, 11, 19, 10, 0, seconds)).toISOString();

  it('draws the bars, zooms within its limits, and has the table for a screen reader — S-120, S-126, S-127', async () => {
    const run = aRun('r1', {
      status: 'succeeded',
      startedAt: at(0),
      finishedAt: at(4),
      steps: [aRunStep(1, { step: 'plan', startedAt: at(0), finishedAt: at(2) })],
    });
    render(<RunGantt run={run} />);
    const user = userEvent.setup();

    expect(screen.getByRole('img', { name: /plan/ })).toHaveAttribute('data-status', 'succeeded');
    expect(screen.getByRole('table')).toHaveTextContent('plan');
    expect(screen.getByRole('button', { name: t('workflow.gantt.zoomOut') })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: t('workflow.gantt.zoomIn') }));
    expect(screen.getByText(t('workflow.gantt.zoom', { zoom: 2 }))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflow.gantt.zoomOut') }));
    await user.click(screen.getByRole('button', { name: t('workflow.gantt.zoomIn') }));
    await user.click(screen.getByRole('button', { name: t('workflow.gantt.fit') }));
    expect(screen.getByText(t('workflow.gantt.zoom', { zoom: 1 }))).toBeVisible();
  });

  it('gathers more than 200 batches and opens a group — S-122, S-123', async () => {
    const steps = Array.from({ length: 201 }, (_, index) =>
      aRunStep(index + 1, {
        step: 'work',
        item: { index, value: `b${String(index)}` },
        startedAt: at(0),
        finishedAt: at(1),
      }),
    );
    render(
      <RunGantt
        run={aRun('r1', { status: 'succeeded', startedAt: at(0), finishedAt: at(2), steps })}
      />,
    );
    const group = screen.getByRole('button', {
      name: t('workflow.gantt.gathered', { step: 'work', count: 201 }),
    });
    expect(group).toHaveAttribute('aria-expanded', 'false');
    await userEvent.setup().click(group);
    expect(group).toHaveAttribute('aria-expanded', 'true');
    expect(screen.getAllByRole('img')).toHaveLength(202);
    await userEvent.setup().click(group);
    expect(group).toHaveAttribute('aria-expanded', 'false');
  });

  it('draws a wait apart, and names a state it does not know — S-121', () => {
    render(
      <RunGantt
        run={aRun('r1', {
          status: 'running',
          startedAt: at(0),
          finishedAt: at(4),
          steps: [
            aRunStep(1, {
              step: 'ask',
              status: 'waiting',
              waitingFor: 'decision',
              startedAt: at(0),
              finishedAt: at(3),
            }),
            aRunStep(2, {
              step: 'odd',
              status: 'teleported' as never,
              startedAt: at(3),
              finishedAt: at(4),
            }),
          ],
        })}
      />,
    );
    expect(screen.getByRole('img', { name: /ask/ })).toHaveAttribute('data-status', 'waiting');
    expect(screen.getByRole('table')).toHaveTextContent(t('workflow.stepStatus.unknown'));
  });

  it('grows while the run goes on, and says when nothing started — S-124', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'Date'] });
    vi.setSystemTime(Date.parse(at(3)));
    const run = aRun('r1', {
      status: 'running',
      startedAt: at(0),
      steps: [aRunStep(1, { step: 'live', status: 'running', startedAt: at(0), finishedAt: null })],
    });
    const { rerender } = render(<RunGantt run={run} />);
    expect(screen.getByText(t('workflow.gantt.span', { duration: '3.0 s' }))).toBeVisible();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2_000);
    });
    expect(screen.getByText(t('workflow.gantt.span', { duration: '5.0 s' }))).toBeVisible();
    rerender(<RunGantt run={{ ...run, steps: [] }} />);
    expect(screen.getByText(t('workflow.gantt.empty'))).toBeVisible();
  });

  it('writes a long run in minutes', () => {
    render(
      <RunGantt
        run={aRun('r1', {
          status: 'succeeded',
          startedAt: at(0),
          finishedAt: at(59),
          steps: [
            aRunStep(1, {
              startedAt: at(0),
              finishedAt: new Date(Date.UTC(2026, 11, 19, 10, 2, 5)).toISOString(),
            }),
          ],
        })}
      />,
    );
    expect(screen.getByText(t('workflow.gantt.span', { duration: '2 min 5 s' }))).toBeVisible();
  });
});

describe('the panel of permissions — plan 42, B-18', () => {
  it('lists the agents and the lines, each a click from the text, and the next time it fires — S-107, S-109, S-137', async () => {
    const onGoLine = vi.fn();
    render(
      <PermissionsPanel
        text={SENSITIVE_TEXT}
        agents={[
          {
            role: 'session',
            name: 'review',
            engine: 'claude',
            engineName: 'Claude',
            model: 'opus',
            effort: null,
            defaulted: true,
            line: 5,
          },
          {
            role: 'responder',
            name: 'architect',
            engine: null,
            engineName: null,
            model: null,
            effort: null,
            defaulted: true,
            line: null,
          },
        ]}
        schedule={{
          cron: '0 9 * * *',
          timezone: 'UTC',
          nextFireAt: null,
          lastFiredAt: null,
          missed: [],
        }}
        onGoLine={onGoLine}
      />,
    );
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: /Session review/ }));
    expect(onGoLine).toHaveBeenCalledWith(5);
    expect(screen.getByRole('button', { name: /Responder architect/ })).toBeDisabled();
    expect(screen.getAllByText(t('workflowEditor.permissions.defaulted'))).toHaveLength(2);
    await user.click(screen.getAllByRole('button', { name: /review/ }).at(-1) as HTMLElement);
    await user.click(
      screen.getByRole('button', { name: t('workflow.activation.line', { line: 5 }) }),
    );
    expect(onGoLine).toHaveBeenLastCalledWith(5);
  });

  it('says there is nothing to see in a text that hands nothing out, and follows the text — S-108, S-110', () => {
    const { rerender } = render(
      <PermissionsPanel text={PLAIN_TEXT} agents={[]} onGoLine={vi.fn()} />,
    );
    expect(screen.getByText(t('workflow.activation.nothingSensitive'))).toBeVisible();
    expect(
      screen.queryByRole('heading', { name: t('workflowEditor.permissions.agents') }),
    ).toBeNull();
    rerender(<PermissionsPanel text={SENSITIVE_TEXT} agents={[]} onGoLine={vi.fn()} />);
    expect(screen.queryByText(t('workflow.activation.nothingSensitive'))).toBeNull();
  });
});

describe('the estimate of a run — plan 42, B-17', () => {
  it('says a range by the last runs, the steps with no data, and why there is none — S-103…S-105', () => {
    const { rerender } = render(
      <CostEstimate
        state={{
          kind: 'range',
          estimate: { min: 0.1, max: 0.25, unit: 'usd', runs: 12, missing: 2, counted: 3 },
        }}
      />,
    );
    expect(screen.getByRole('note')).toHaveTextContent('12');
    expect(screen.getByText(t('workflowEditor.estimate.missing', { count: 2 }))).toBeVisible();
    rerender(
      <CostEstimate
        state={{
          kind: 'range',
          estimate: { min: 1, max: 2, unit: 'credits', runs: 1, missing: 0, counted: 1 },
        }}
      />,
    );
    expect(screen.getByRole('note')).toHaveTextContent('credits');
    rerender(<CostEstimate state={{ kind: 'none' }} />);
    expect(screen.getByText(t('workflowEditor.estimate.none'))).toBeVisible();
    rerender(<CostEstimate state={{ kind: 'reading' }} />);
    expect(screen.queryByRole('note')).toBeNull();
  });
});

describe('the control of "where it fails most" — plan 42, B-16', () => {
  function aLayer(more: Partial<FailureLayer> = {}): FailureLayer {
    return {
      on: false,
      toggle: vi.fn(),
      version: 'all',
      setVersion: vi.fn(),
      trigger: 'all',
      setTrigger: vi.fn(),
      runs: null,
      marks: undefined,
      ...more,
    };
  }

  it('turns on, filters by version and trigger, and shows the legend of the bands — S-99, S-151', async () => {
    const layer = aLayer();
    const { rerender } = render(<FailureLayerControls layer={layer} />);
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.failures.toggle') }));
    expect(layer.toggle).toHaveBeenCalled();
    expect(screen.queryByRole('list')).toBeNull();

    const on = aLayer({ on: true, runs: 7 });
    rerender(<FailureLayerControls layer={on} />);
    await user.selectOptions(screen.getByLabelText(t('workflowEditor.failures.version')), 'active');
    expect(on.setVersion).toHaveBeenCalledWith('active');
    await user.selectOptions(
      screen.getByLabelText(t('workflowEditor.failures.trigger')),
      'schedule',
    );
    expect(on.setTrigger).toHaveBeenCalledWith('schedule');
    expect(screen.getByText(t('workflowEditor.failures.runs', { count: 7 }))).toBeVisible();
    const legend = screen.getByRole('list', { name: t('workflowEditor.failures.legend') });
    expect(within(legend).getAllByRole('listitem')).toHaveLength(4);
    await waitFor(() => {
      expect(
        screen.getByRole('button', { name: t('workflowEditor.failures.toggle') }),
      ).toHaveAttribute('aria-pressed', 'true');
    });
  });
});
