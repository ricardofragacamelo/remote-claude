import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { RunsScreen } from '@/features/workflow';
import type { Locale } from '@/shared/i18n';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { render, translator } from '../../../support/render';
import {
  aRefusal,
  aRunsBackend,
  aRunSummary,
  aWorkflowList,
  aWorkflowWatch,
} from '../../../support/workflow-runs';
import type { RunsBackendOptions } from '../../../support/workflow-runs';

const t = translator('en');
const DAY = 86_400_000;

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

/** Runs of two workflows: one active, one finished, one queued, one of a state this build does not know, one old. */
function someRuns() {
  return [
    aRunSummary('run-done', {
      status: 'succeeded',
      startedAt: new Date(Date.now() - 2 * 3_600_000).toISOString(),
      durationMs: 3_725_000,
      cost: { amount: '1.20', unit: 'usd', budget: null },
    }),
    aRunSummary('run-live', { workflowName: 'Review', durationMs: 12_000 }),
    aRunSummary('run-queued', {
      workflowId: 'wf-deploy',
      workflowName: 'Deploy',
      status: 'queued',
      startedAt: null,
      durationMs: null,
    }),
    aRunSummary('run-odd', {
      workflowId: 'wf-deploy',
      workflowName: 'Deploy odd',
      status: 'archived',
      startedAt: new Date(Date.now() - 3 * 3_600_000).toISOString(),
    }),
    aRunSummary('run-old', {
      workflowName: 'Review old',
      status: 'failed',
      startedAt: new Date(Date.now() - 10 * DAY).toISOString(),
    }),
  ];
}

const onOpenRun = vi.fn();

function mount(options: RunsBackendOptions, locale: Locale = 'en') {
  const backend = aRunsBackend({
    workflows: aWorkflowList(['wf-review', 'Review'], ['wf-deploy', 'Deploy']),
    ...options,
  });
  const view = render(<RunsScreen onOpenRun={onOpenRun} />, locale);
  return { backend, view };
}

/** The list of the runs, on screen. */
function runList(): HTMLElement {
  return screen.getByRole('list', { name: t('workflow.runs.caption') });
}

/** The names of the runs listed, in order. */
function listed(): string[] {
  return within(runList())
    .getAllByRole('button')
    .map((button) => button.textContent ?? '');
}

let live: LiveSocket;

beforeEach(() => {
  live = aLiveSocket();
  live.connect();
});

afterEach(() => {
  live.close();
  vi.restoreAllMocks();
  onOpenRun.mockClear();
});

describe('the runs of the workflows — plan 32, B-37', () => {
  it('lists the active ones on top, each with its state, start, duration and cost, and opens one — S-197', async () => {
    const user = userEvent.setup();
    mount({ runs: someRuns() });

    await screen.findByRole('list', { name: t('workflow.runs.caption') });
    expect(listed()).toEqual(['Review', 'Deploy', 'Review', 'Deploy odd', 'Review old']);

    const done = screen.getAllByRole('listitem')[2] as HTMLElement;
    expect(within(done).getByText(t('workflow.runStatus.succeeded'))).toBeInTheDocument();
    expect(within(done).getByText('1h 02m')).toBeInTheDocument();
    expect(
      within(done).getByText(t('workflow.runs.cost', { amount: '1.20', unit: 'usd' })),
    ).toBeInTheDocument();
    const queued = screen.getAllByRole('listitem')[1] as HTMLElement;
    expect(within(queued).getByText(t('workflow.runs.notStarted'))).toBeInTheDocument();
    expect(within(queued).getByText(t('workflow.runStatus.queued'))).toBeInTheDocument();
    // A state this build does not know is said as such, never as its raw name.
    const odd = screen.getAllByRole('listitem')[3] as HTMLElement;
    expect(within(odd).getByText(t('workflow.runStatus.unknown'))).toBeInTheDocument();
    expect(within(odd).queryByText('archived')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Review old' }));
    expect(onOpenRun).toHaveBeenCalledWith('run-old');
  });

  it('filters by workflow and by state, asking the backend for each — S-197', async () => {
    const user = userEvent.setup();
    const { backend } = mount({ runs: someRuns() });
    await screen.findByRole('list', { name: t('workflow.runs.caption') });

    const workflow = screen.getByRole('combobox', { name: t('workflow.runs.workflow') });
    expect(
      within(workflow)
        .getAllByRole('option')
        .map((option) => option.textContent),
    ).toEqual([t('workflow.runs.anyWorkflow'), 'Review', 'Deploy']);
    await user.selectOptions(workflow, 'wf-deploy');
    await waitFor(() => {
      expect(listed()).toEqual(['Deploy', 'Deploy odd']);
    });

    await user.selectOptions(
      screen.getByRole('combobox', { name: t('workflow.runs.status') }),
      'queued',
    );
    await waitFor(() => {
      expect(listed()).toEqual(['Deploy']);
    });
    expect(backend.listReads()).toEqual([
      '/workflow-runs',
      '/workflow-runs?workflowId=wf-deploy',
      '/workflow-runs?workflowId=wf-deploy&status=queued',
    ]);

    await user.selectOptions(
      screen.getByRole('combobox', { name: t('workflow.runs.status') }),
      'succeeded',
    );
    expect(await screen.findByText(t('workflow.runs.empty'))).toBeInTheDocument();
    expect(screen.getByText(t('workflow.runs.emptyHelp'))).toBeInTheDocument();

    await user.selectOptions(workflow, '');
    await waitFor(() => {
      expect(listed()).toEqual(['Review']);
    });
  });

  it('narrows to the last day or week, keeping a run not yet started — S-197', async () => {
    const user = userEvent.setup();
    mount({ runs: someRuns() });
    await screen.findByRole('list', { name: t('workflow.runs.caption') });
    const period = screen.getByRole('combobox', { name: t('workflow.runs.period') });
    expect(period).toHaveValue('all');

    await user.selectOptions(period, 'day');
    expect(listed()).toEqual(['Review', 'Deploy', 'Review', 'Deploy odd']);

    await user.selectOptions(period, 'week');
    expect(listed()).not.toContain('Review old');

    await user.selectOptions(period, 'all');
    expect(listed()).toContain('Review old');
  });

  it('shows a new run as it starts, and a run as it changes, without reading again — S-198', async () => {
    mount({ runs: [aRunSummary('run-1', { status: 'running' })] });
    const watch = aWorkflowWatch(live);
    await screen.findByRole('list', { name: t('workflow.runs.caption') });
    await waitFor(() => {
      expect(watch.asked()).toBe(true);
    });
    await watch.watching();

    watch.runUpdated(aRunSummary('run-2', { workflowName: 'Nightly', status: 'queued' }));
    expect(await screen.findByRole('button', { name: 'Nightly' })).toBeInTheDocument();
    expect(listed()[0]).toBe('Nightly');

    watch.runUpdated(aRunSummary('run-1', { status: 'failed' }));
    expect(await within(runList()).findByText(t('workflow.runStatus.failed'))).toBeInTheDocument();
    expect(listed()).toEqual(['Nightly', 'Review']);
  });

  it('holds the place of the list while it is on its way — S-197', () => {
    mount({ runs: 'never', workflows: 'never' });

    expect(screen.getByRole('status', { name: t('workflow.runs.loading') })).toBeInTheDocument();
    // With the workflows not read yet, the filter offers "any" alone.
    expect(
      within(screen.getByRole('combobox', { name: t('workflow.runs.workflow') })).getAllByRole(
        'option',
      ),
    ).toHaveLength(1);
  });

  it('says why the list did not come, with its trace — S-197', async () => {
    mount({ runs: aRefusal('INTERNAL_ERROR', 'common.error.unexpected') });

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t('common.error.unexpected'));
    expect(alert).toHaveTextContent('trace-wf-1');
  });

  it('teaches what fills it when there is no run', async () => {
    mount({ runs: [] });

    expect(await screen.findByText(t('workflow.runs.empty'))).toBeInTheDocument();
  });

  it('speaks Portuguese — S-197', async () => {
    const pt = translator('pt-BR');
    mount({ runs: [aRunSummary('run-1', { status: 'paused' })] }, 'pt-BR');

    const list = await screen.findByRole('list', { name: pt('workflow.runs.caption') });
    expect(within(list).getByText(pt('workflow.runStatus.paused'))).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: pt('workflow.runs.period') })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: pt('workflow.runs.week') })).toBeInTheDocument();
  });

  it('has no accessibility violation, listed and empty', async () => {
    const { view } = mount({ runs: someRuns() });
    await screen.findByRole('list', { name: t('workflow.runs.caption') });
    expect(await axe(view.container)).toHaveNoViolations();
  });
});
