import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { WorkflowSessionBadge, WorkflowStatusItem } from '@/features/workflow';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { renderRouted, translator } from '../../../support/render';
import {
  aBatch,
  aRefusal,
  aRun,
  aRunsBackend,
  aRunSummary,
  aWorkflowWatch,
} from '../../../support/workflow-runs';

const t = translator('en');

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

let live: LiveSocket;

beforeEach(() => {
  live = aLiveSocket();
  live.connect();
});

afterEach(() => {
  live.close();
  vi.restoreAllMocks();
});

/** "A workflow is running", in the status bar — plan 32, B-39. */
describe('the workflows running, in the status bar', () => {
  it('counts the active runs and the step of the newest, and opens the runs — S-207', async () => {
    const user = userEvent.setup();
    aRunsBackend({
      runs: [
        aRunSummary('run-1', { workflowName: 'Nightly' }),
        aRunSummary('run-2', { workflowName: 'Old', status: 'succeeded' }),
        aRunSummary('run-3', { workflowName: 'Queued', status: 'queued', startedAt: null }),
      ],
    });
    const app = renderRouted(<WorkflowStatusItem />);

    const item = await screen.findByRole('button', {
      name: t('workflow.status.label', { count: 2, name: 'Nightly' }),
    });
    expect(item).toHaveTextContent(t('workflow.status.short', { count: 2, step: 'review' }));

    await user.click(item);
    await waitFor(() => {
      expect(app.path()).toBe('/workflows/runs');
    });
  });

  it('says how far the batches of the newest run went, live, and goes when nothing runs — plan 34, S-187', async () => {
    aRunsBackend({
      runs: [aRunSummary('run-1', { workflowName: 'Batches' })],
      open: {
        'run-1': aRun('run-1', {
          items: [aBatch(0, { status: 'done' }), aBatch(1, { status: 'running' }), aBatch(2)],
        }),
      },
    });
    renderRouted(<WorkflowStatusItem />);
    const watch = aWorkflowWatch(live);

    const name = t('workflow.status.label', { count: 1, name: 'Batches' });
    const item = await screen.findByRole('button', { name });
    await waitFor(() => {
      expect(item).toHaveTextContent(t('workflow.status.batches', { count: 1, done: 1, total: 3 }));
    });
    await waitFor(() => {
      expect(watch.asked()).toBe(true);
    });
    await watch.watching();
    watch.itemUpdated('run-1', aBatch(1, { status: 'done' }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name })).toHaveTextContent(
        t('workflow.status.batches', { count: 1, done: 2, total: 3 }),
      );
    });
    watch.runUpdated(aRunSummary('run-1', { workflowName: 'Batches', status: 'succeeded' }));
    await waitFor(() => {
      expect(screen.queryByRole('button', { name })).toBeNull();
    });
  });

  it('says no step for a run that has none yet — S-207', async () => {
    aRunsBackend({ runs: [aRunSummary('run-1', { status: 'queued', position: null })] });
    renderRouted(<WorkflowStatusItem />);

    expect(
      await screen.findByRole('button', {
        name: t('workflow.status.label', { count: 1, name: 'Review' }),
      }),
    ).toHaveTextContent(t('workflow.status.short', { count: 1, step: '' }).trim());
  });

  it('is not there without an active run, and goes when the last one ends — S-207', async () => {
    const backend = aRunsBackend({ runs: [aRunSummary('run-1')] });
    renderRouted(<WorkflowStatusItem />);
    const watch = aWorkflowWatch(live);

    const name = t('workflow.status.label', { count: 1, name: 'Review' });
    expect(await screen.findByRole('button', { name })).toBeInTheDocument();
    await waitFor(() => {
      expect(watch.asked()).toBe(true);
    });
    await watch.watching();
    watch.runUpdated(aRunSummary('run-1', { status: 'succeeded' }));

    await waitFor(() => {
      expect(screen.queryByRole('button', { name })).toBeNull();
    });
    // The first read, and the one the opening of the watch asks for (plan 37, D-64) — the end of the
    // run itself comes by the event, never by reading again.
    expect(backend.listReads()).toHaveLength(2);
  });

  it('shows nothing while the runs are read, or when they could not be', async () => {
    aRunsBackend({ runs: aRefusal() });
    const app = renderRouted(<WorkflowStatusItem />);

    await waitFor(() => {
      expect(screen.queryByRole('button')).toBeNull();
    });
    expect(app.container.querySelector('button')).toBeNull();
  });

  it('speaks Portuguese — S-207', async () => {
    const pt = translator('pt-BR');
    aRunsBackend({ runs: [aRunSummary('run-1', { workflowName: 'Noturno' })] });
    renderRouted(<WorkflowStatusItem />, 'pt-BR');

    expect(
      await screen.findByRole('button', {
        name: pt('workflow.status.label', { count: 1, name: 'Noturno' }),
      }),
    ).toHaveTextContent(pt('workflow.status.short', { count: 1, step: 'review' }));
  });
});

/** "Opened by the workflow X" on a session a run opened — plan 32, B-39. */
describe('the badge of a session a workflow opened', () => {
  it('names the workflow by the run, and leads to the run — S-206', async () => {
    aRunsBackend({
      open: {
        'run-7': aRun('run-7', { workflow: { id: 'wf', name: 'Nightly', version: 2, hash: 'h' } }),
      },
    });
    const app = renderRouted(<WorkflowSessionBadge runId="run-7" />);

    const link = await screen.findByRole('link', {
      name: t('workflow.badge.opened', { name: 'Nightly' }),
    });
    expect(link).toHaveAttribute('href', '/workflows/runs/run-7');
    expect(await axe(app.container)).toHaveNoViolations();

    await userEvent.setup().click(link);
    await waitFor(() => {
      expect(app.path()).toBe('/workflows/runs/run-7');
    });
  });

  it('says "a workflow" while the run is read, or when it cannot be — S-206', async () => {
    aRunsBackend({ open: { 'run-7': 'never', 'run-8': aRefusal() } });
    renderRouted(
      <>
        <WorkflowSessionBadge runId="run-7" />
        <WorkflowSessionBadge runId="run-8" />
      </>,
    );

    const links = await screen.findAllByRole('link', { name: t('workflow.badge.unnamed') });
    expect(links.map((link) => link.getAttribute('href'))).toEqual([
      '/workflows/runs/run-7',
      '/workflows/runs/run-8',
    ]);
  });

  it('speaks Portuguese — S-206', async () => {
    const pt = translator('pt-BR');
    aRunsBackend({ open: { 'run-7': aRun('run-7') } });
    renderRouted(<WorkflowSessionBadge runId="run-7" />, 'pt-BR');

    expect(
      await screen.findByRole('link', { name: pt('workflow.badge.opened', { name: 'Review' }) }),
    ).toBeInTheDocument();
  });
});
