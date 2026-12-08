import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { listedEngines } from '../../support/engines';
import { mountApp } from '../../support/app';
import { translator } from '../../support/render';
import {
  aRun,
  aRunsBackend,
  aRunStep,
  aRunSummary,
  aStepSession,
  aWorkflowList,
  RUN_FOLDER,
} from '../../support/workflow-runs';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The frame's own reads, the workflows, their runs and one run, whole. */
function aBackend(): void {
  const workflows = aWorkflowList(['wf-review', 'Review']);
  aRunsBackend({
    workflows: {
      ...workflows,
      items: workflows.items.map((item) => ({
        ...item,
        lastRun: { id: 'run-1', status: 'running', startedAt: null },
      })),
    },
    runs: [aRunSummary('run-1')],
    open: {
      'run-1': aRun('run-1', { steps: [aRunStep(1, { session: aStepSession('ses-1') })] }),
      'run-2': aRun('run-2', {
        origin: 'imported',
        steps: [
          aRunStep(1, {
            session: {
              ...aStepSession('ses-2'),
              conversation: { engine: 'claude', id: 'conv-2' },
              available: true,
            },
          }),
        ],
      }),
    },
    other: (path) => (path === '/workspaces/open-folders' ? { folders: [] } : listedEngines(path)),
  });
}

describe('the workflows and their runs, screens of their own — plan 32, B-36…B-38', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('lists the workflows at /workflows, and opens the last run of one', async () => {
    const user = userEvent.setup();
    aBackend();
    const app = mountApp('/workflows');

    expect(
      await screen.findByRole('heading', { level: 1, name: t('workflow.screen.title') }),
    ).toBeVisible();
    await user.click(await screen.findByRole('button', { name: t('workflow.runStatus.running') }));

    await waitFor(() => {
      expect(app.path()).toBe('/workflows/runs/run-1');
    });
    expect(
      await screen.findByRole('heading', { level: 1, name: t('workflow.panel.title') }),
    ).toBeVisible();
  });

  it('lists the runs at /workflows/runs, and opens one — S-197', async () => {
    const user = userEvent.setup();
    aBackend();
    const app = mountApp('/workflows/runs');

    expect(
      await screen.findByRole('heading', { level: 1, name: t('workflow.runsScreen.title') }),
    ).toBeVisible();
    await user.click(await screen.findByRole('button', { name: 'Review' }));

    await waitFor(() => {
      expect(app.path()).toBe('/workflows/runs/run-1');
    });
    expect(await screen.findByRole('tablist')).toBeInTheDocument();
    expect(await axe(app.container)).toHaveNoViolations();
  });

  it('watches the session of a run in the panel of its folder — S-205', async () => {
    const user = userEvent.setup();
    aBackend();
    const app = mountApp('/workflows/runs/run-1');

    await user.click(await screen.findByRole('button', { name: t('workflow.panel.watch') }));

    await waitFor(() => {
      expect(app.path()).toBe('/workbench');
    });
    expect(app.search()).toMatchObject({ folder: RUN_FOLDER, session: 'ses-1' });
  });

  it('opens, read-only, the conversation of an imported run this installation has — plan 33, S-125', async () => {
    const user = userEvent.setup();
    aBackend();
    const app = mountApp('/workflows/runs/run-2');

    await user.click(
      await screen.findByRole('button', { name: t('workflow.runImported.openConversation') }),
    );

    await waitFor(() => {
      expect(app.path()).toBe('/workbench');
    });
    expect(app.search()).toMatchObject({ folder: RUN_FOLDER, conversation: 'conv-2' });
  });

  it('speaks Portuguese', async () => {
    const pt = translator('pt-BR');
    aBackend();
    mountApp('/workflows/runs', 'pt-BR');

    expect(
      await screen.findByRole('heading', { level: 1, name: pt('workflow.runsScreen.title') }),
    ).toBeVisible();
  });
});
