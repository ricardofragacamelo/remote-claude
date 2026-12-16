import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import { setCanvasLoader } from '@/features/workflow-flow';
import * as authService from '@/features/auth/services/auth.service';
import { listedEngines } from '../../support/engines';
import { mountApp } from '../../support/app';
import { translator } from '../../support/render';
import { anEditedWorkflow } from '../../support/workflow-editor';
import {
  aRun,
  aRunsBackend,
  aRunStep,
  aStepError,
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

/** The models of the product, as `GET /workflow-templates` answers them. */
const TEMPLATES = {
  templates: [
    {
      id: 'untilDone',
      titleKey: 'workflow.template.untilDoneTitle',
      descriptionKey: 'workflow.template.untilDoneDescription',
      inputs: [],
      available: true,
      budgetRequired: false,
    },
  ],
};

/** The frame's own reads, the workflows, their runs and one run, whole. */
function aBackend(extra: (path: string) => unknown = () => undefined) {
  const workflows = aWorkflowList(['wf-review', 'Review']);
  return aRunsBackend({
    workflows: {
      ...workflows,
      items: workflows.items.map((item) => ({
        ...item,
        lastRun: { id: 'run-1', status: 'running', startedAt: null },
      })),
    },
    runs: [aRunSummary('run-1')],
    open: {
      'run-1': aRun('run-1', {
        steps: [aRunStep(1, { session: aStepSession('ses-1') })],
      }),
      'run-3': aRun('run-3', {
        status: 'failed',
        steps: [aRunStep(1, { status: 'failed', error: aStepError() })],
      }),
      // A run whose definition changed under it: "edit and resume" (plan 36, B-25).
      'run-4': aRun('run-4', {
        status: 'failed',
        steps: [
          aRunStep(1, {
            step: 'check',
            status: 'failed',
            error: aStepError({
              kind: 'definitionChanged',
              remediations: ['editAndResume', 'stop'],
            }),
          }),
        ],
      }),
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
    other: (path) => {
      const answered = extra(path);
      if (answered !== undefined) {
        return answered;
      }
      if (path === '/workflow-templates') {
        return TEMPLATES;
      }
      return path === '/workspaces/open-folders'
        ? {
            folders: [{ path: RUN_FOLDER, rootLabel: 'srv', state: 'available' }],
          }
        : listedEngines(path);
    },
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
      await screen.findByRole('heading', {
        level: 1,
        name: t('workflow.screen.title'),
      }),
    ).toBeVisible();
    await user.click(
      await screen.findByRole('button', {
        name: t('workflow.runStatus.running'),
      }),
    );

    await waitFor(() => {
      expect(app.path()).toBe('/workflows/runs/run-1');
    });
    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: t('workflow.panel.title'),
      }),
    ).toBeVisible();
  });

  it('opens the editor of a workflow from the list, and comes back — plan 36, B-08, S-31', async () => {
    const CANVAS = 'canvas';
    setCanvasLoader(() => Promise.resolve(() => <p>{CANVAS}</p>));
    const user = userEvent.setup();
    aBackend((path) => {
      if (path === '/workflows/wf-review') {
        return anEditedWorkflow(null, { id: 'wf-review', name: 'Review' });
      }
      return path === '/workflow-actions' ? { actions: [] } : undefined;
    });
    const app = mountApp('/workflows');

    await user.click(await screen.findByRole('button', { name: 'Review' }));

    await waitFor(() => {
      expect(app.path()).toBe('/workflows/wf-review/edit');
    });
    const heading = await screen.findByRole('heading', {
      level: 1,
      name: t('workflowEditor.screen.title'),
    });
    expect(heading).toBeVisible();
    // The editor fills the screen: a heading of one line, no ceiling of width (plan 39, S-42).
    expect(heading).toHaveClass('text-ui');
    expect(document.querySelector('.max-w-7xl, .max-w-4xl')).toBeNull();
    // The help says the modes, the palette, the problems and the assistant (plan 39, S-95).
    await user.click(screen.getByRole('button', { name: t('help.panel.open') }));
    const help = await screen.findByRole('complementary');
    for (const part of ['what', 'states', 'notRecorded'] as const) {
      expect(help).toHaveTextContent(t(`workflowEditor.help.${part}`));
    }
    for (const word of ['Visual', 'Text', 'with N', 'problems', 'Assistant']) {
      expect(t('workflowEditor.help.what')).toContain(word);
    }
    await user.click(screen.getByRole('button', { name: t('help.panel.open') }));
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.top.back') }));
    await waitFor(() => {
      expect(app.path()).toBe('/workflows');
    });
    setCanvasLoader();
  });

  it('edits to resume: from an error to the editor of the run, and back to resume in the version saved — plan 36, S-127', async () => {
    setCanvasLoader(() => Promise.resolve(() => <div />));
    const user = userEvent.setup();
    aBackend((path) => {
      if (path === '/workflows/wf-review') {
        return anEditedWorkflow(null, { id: 'wf-review', name: 'Review' });
      }
      return path === '/workflow-actions' ? { actions: [] } : undefined;
    });
    const app = mountApp('/workflows/runs/run-4?tab=errors');

    await user.click(
      await screen.findByRole('button', { name: t('workflow.remediation.editAndResume') }),
    );
    await waitFor(() => {
      expect(app.path()).toBe('/workflows/wf-review/edit');
    });
    expect(app.search()).toEqual({ run: 'run-4', error: 1, step: 'check', version: 1 });

    await user.click(await screen.findByRole('button', { name: t('workflowEditor.resume.back') }));
    await waitFor(() => {
      expect(app.path()).toBe('/workflows/runs/run-4');
    });
    expect(app.search()).toMatchObject({ tab: 'flow', node: 'check', resume: 1, version: 3 });
    const ask = await screen.findByRole('dialog', {
      name: t('workflow.resumeEdit.title', { version: 3 }),
    });
    await user.click(screen.getByRole('button', { name: t('workflow.resumeEdit.cancel') }));
    await waitFor(() => {
      expect(app.search()).toEqual({ tab: 'flow', node: 'check' });
    });
    expect(ask).not.toBeInTheDocument();
    setCanvasLoader();
  });

  it('lists the runs at /workflows/runs, and opens one — S-197', async () => {
    const user = userEvent.setup();
    aBackend();
    const app = mountApp('/workflows/runs');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: t('workflow.runsScreen.title'),
      }),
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
    expect(app.search()).toMatchObject({
      folder: RUN_FOLDER,
      session: 'ses-1',
    });
  });

  it('opens, read-only, the conversation of an imported run this installation has — plan 33, S-125', async () => {
    const user = userEvent.setup();
    aBackend();
    const app = mountApp('/workflows/runs/run-2');

    await user.click(
      await screen.findByRole('button', {
        name: t('workflow.runImported.openConversation'),
      }),
    );

    await waitFor(() => {
      expect(app.path()).toBe('/workbench');
    });
    expect(app.search()).toMatchObject({
      folder: RUN_FOLDER,
      conversation: 'conv-2',
    });
  });

  it('runs a model at /workflows/run, its help a click away, and opens the run — plan 34, B-30, S-196', async () => {
    const user = userEvent.setup();
    const backend = aBackend();
    backend.respond((path) =>
      Promise.resolve(
        (path.endsWith('/customize')
          ? { id: 'wf-review', name: 'Review' }
          : { runId: 'run-1', held: false }) as never,
      ),
    );
    const app = mountApp('/workflows/run');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: t('workflow.templates.title'),
      }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: t('workflow.navigation.entry') })).toHaveAttribute(
      'aria-current',
      'page',
    );
    await user.click(
      await screen.findByRole('button', {
        name: new RegExp(`^${t('workflow.template.untilDoneTitle')}`),
      }),
    );
    await user.click(
      screen.getByRole('button', {
        name: t('help.learnMore.label', {
          topic: t('workflow.topic.autonomyHeading'),
        }),
      }),
    );
    await waitFor(() => {
      expect(document.getElementById('help-autonomy')).toHaveFocus();
    });
    expect(screen.getByText(t('workflow.topic.autonomyBody'))).toBeInTheDocument();

    const folder = screen.getByRole('combobox', {
      name: t('workflow.runForm.folder'),
    });
    await user.selectOptions(folder, await screen.findByRole('option', { name: RUN_FOLDER }));
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.customize') }));
    await waitFor(() => {
      expect(app.path()).toBe('/workflows');
    });
    expect(app.search()).toMatchObject({ created: 'wf-review' });
    const created = await screen.findByRole('row', { name: /Review/ });
    expect(created).toHaveAttribute('aria-current', 'true');
  });

  it('goes to the models from "New workflow" and back, and to every run from the list — plan 34, S-227', async () => {
    const user = userEvent.setup();
    aBackend();
    const app = mountApp('/workflows');

    await user.click(await screen.findByRole('button', { name: t('workflow.list.new') }));
    await user.click(await screen.findByRole('menuitem', { name: t('workflow.newMenu.template') }));
    await waitFor(() => {
      expect(app.path()).toBe('/workflows/run');
    });
    await user.click(await screen.findByRole('button', { name: t('workflow.templates.back') }));
    await waitFor(() => {
      expect(app.path()).toBe('/workflows');
    });

    await user.click(await screen.findByRole('button', { name: t('workflow.list.more') }));
    await user.click(await screen.findByRole('menuitem', { name: t('workflow.list.allRuns') }));
    await waitFor(() => {
      expect(app.path()).toBe('/workflows/runs');
    });
  });

  it('keeps the models a command of the palette, with no place of their own — plan 34, S-227', async () => {
    const user = userEvent.setup();
    aBackend();
    const app = mountApp('/workflows');

    expect(await screen.findByRole('link', { name: t('workflow.navigation.entry') })).toBeVisible();
    expect(screen.queryByRole('link', { name: t('workflow.navigation.run') })).toBeNull();
    await user.click(screen.getByRole('button', { name: t('navigation.manage.label') }));
    await user.click(await screen.findByRole('menuitem', { name: t('command.palette.show') }));
    const palette = await screen.findByRole('dialog', { name: t('palette.dialog.title') });
    await user.type(within(palette).getByRole('combobox'), t('workflow.navigation.run'));
    await user.click(
      await within(palette).findByRole('option', {
        name: new RegExp(t('workflow.navigation.run')),
      }),
    );
    await waitFor(() => {
      expect(app.path()).toBe('/workflows/run');
    });
  });

  it('opens the help of the remediations from an error of the panel — S-196', async () => {
    const user = userEvent.setup();
    aBackend();
    mountApp('/workflows/runs/run-3');

    await user.click(await screen.findByRole('tab', { name: t('workflow.panel.errors') }));
    await user.click(
      screen.getByRole('button', {
        name: t('help.learnMore.label', {
          topic: t('workflow.topic.remediationsHeading'),
        }),
      }),
    );
    await waitFor(() => {
      expect(document.getElementById('help-remediations')).toHaveFocus();
    });
    for (const key of [
      'workflow.topic.verificationHeading',
      'workflow.topic.preflightHeading',
      'workflow.topic.parkingHeading',
    ]) {
      expect(screen.getByRole('heading', { name: t(key) })).toBeInTheDocument();
    }
  });

  it('speaks Portuguese', async () => {
    const pt = translator('pt-BR');
    aBackend();
    mountApp('/workflows/runs', 'pt-BR');

    expect(
      await screen.findByRole('heading', {
        level: 1,
        name: pt('workflow.runsScreen.title'),
      }),
    ).toBeVisible();
  });
});
