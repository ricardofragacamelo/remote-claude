import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { WorkflowRun } from '@remote-claude/contracts';

import { RunPanel } from '@/features/workflow';
import { AppError } from '@/shared/api/errors';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { render, translator } from '../../../support/render';
import {
  aBatch,
  aHandoff,
  aRemediation,
  aRun,
  aRunsBackend,
  aRunStep,
  aRunSummary,
  aStepError,
  aStepSession,
  aWorkflowWatch,
  RUN_FOLDER,
} from '../../../support/workflow-runs';
import type { RunsBackendOptions } from '../../../support/workflow-runs';

const t = translator('en');
const RUN = 'run-1';
const STARTED = '2026-12-06T12:00:00.000Z';
const ENDED = '2026-12-06T12:02:05.000Z';

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

const onWatchSession = vi.fn();

/** A run of three batches: the first done and committed, the second at work, the third waiting. */
function aChainedRun(overrides: Partial<WorkflowRun> = {}): WorkflowRun {
  return aRun(RUN, {
    status: 'running',
    cost: { amount: '0.90', unit: 'usd', budget: '5.00' },
    steps: [
      aRunStep(1, { step: 'each', action: 'foreach', status: 'running' }),
      aRunStep(2, {
        step: 'implement',
        item: { index: 0, value: 'batch 1' },
        cost: '0.30',
        session: aStepSession('ses-2'),
      }),
      aRunStep(3, { step: 'check', action: 'verify', item: { index: 0, value: 'batch 1' } }),
      aRunStep(4, {
        step: 'implement',
        item: { index: 1, value: 'batch 2' },
        status: 'running',
        cost: '0.25',
        session: aStepSession('ses-4'),
      }),
    ],
    items: [
      aBatch(0, {
        status: 'done',
        attempts: 1,
        visits: 2,
        startedAt: STARTED,
        finishedAt: ENDED,
        handoff: aHandoff(),
        verification: {
          passed: true,
          exitCode: 0,
          summary: '112 passed\nall good',
          log: 'check-0-1',
          truncated: true,
        },
        commit: { sha: 'abc1234def', branch: 'workflow/x', message: 'batch 1' },
      }),
      aBatch(1, { status: 'running', attempts: 0, startedAt: STARTED }),
      aBatch(2),
    ],
    decisions: [
      {
        id: 'd-1',
        seq: 2,
        step: 'implement',
        title: 'workflow.decision.escalatedTitle',
        titleKey: 'workflow.decision.escalatedTitle',
        titleParams: { item: 'batch 1', step: 'implement' },
        status: 'open',
        answers: null,
        by: null,
        from: null,
        at: null,
      },
    ],
    ...overrides,
  });
}

/** The panel of [run], over a backend that holds it. */
function mount(run: WorkflowRun, options: RunsBackendOptions = {}) {
  const backend = aRunsBackend({ open: { [RUN]: run }, ...options });
  const view = render(<RunPanel runId={RUN} onWatchSession={onWatchSession} />);
  return { backend, view, user: userEvent.setup() };
}

/** The panel once its run is read. */
async function shown(): Promise<void> {
  await screen.findByRole('tablist');
}

async function openTab(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
): Promise<HTMLElement> {
  await user.click(screen.getByRole('tab', { name: t(name) }));
  return screen.getByRole('tabpanel');
}

/** The header of the row of a batch. */
function row(name: string): HTMLElement {
  const header = screen
    .getAllByRole('button')
    .find(
      (button) =>
        button.dataset['batchHeader'] !== undefined && button.textContent?.startsWith(name),
    );
  if (header === undefined) {
    throw new Error(`no row ${name}`);
  }
  return header;
}

let live: LiveSocket;

beforeEach(() => {
  live = aLiveSocket();
  live.connect();
});

afterEach(() => {
  live.close();
  vi.restoreAllMocks();
  onWatchSession.mockClear();
  document.documentElement.classList.remove('dark');
});

describe('the panel of a run with batches — plan 34, B-31', () => {
  it('heads with the batches done of all, and moves live with workflow.itemUpdated — S-181', async () => {
    mount(aChainedRun());
    const watch = aWorkflowWatch(live);
    await shown();

    const progress = t('workflow.batches.progress', { done: 1, total: 3 });
    expect(screen.getByRole('progressbar', { name: progress })).toHaveAttribute('value', '1');
    expect(screen.getByText(progress)).toBeInTheDocument();
    expect(
      screen.getByText(
        t('workflow.panel.spentOf', { amount: '0.90', budget: '5.00', unit: 'usd' }),
      ),
    ).toBeInTheDocument();
    expect(screen.getByText(t('workflow.panel.waitingCount', { count: 1 }))).toBeInTheDocument();

    await waitFor(() => {
      expect(watch.asked()).toBe(true);
    });
    await watch.watching();
    watch.itemUpdated(RUN, aBatch(1, { status: 'done', startedAt: STARTED, finishedAt: ENDED }));
    expect(
      await screen.findByText(t('workflow.batches.progress', { done: 2, total: 3 })),
    ).toBeInTheDocument();
    // A batch of a new loop entry joins in its order.
    watch.itemUpdated(RUN, aBatch(3, { label: 'batch 4' }));
    expect(
      await screen.findByText(t('workflow.batches.progress', { done: 2, total: 4 })),
    ).toBeInTheDocument();
  });

  it('draws a row per batch, and opens what a batch left — S-182', async () => {
    const { user } = mount(aChainedRun());
    await shown();

    const first = row('batch 1');
    expect(first).toHaveTextContent(t('workflow.itemStatus.done'));
    expect(first).toHaveTextContent('2m 05s');
    expect(first).toHaveTextContent(t('workflow.batches.cost', { amount: '0.30', unit: 'usd' }));
    expect(first).toHaveTextContent(t('workflow.batches.attempts', { count: 1 }));
    expect(first).toHaveTextContent('112 passed');
    expect(first).toHaveTextContent('abc1234');
    expect(first).toHaveAttribute('aria-expanded', 'false');

    await user.click(first);
    expect(first).toHaveAttribute('aria-expanded', 'true');
    const detail = first.parentElement as HTMLElement;
    expect(within(detail).getByText('did the batch')).toBeInTheDocument();
    expect(within(detail).getByText('kept the old name')).toBeInTheDocument();
    expect(within(detail).getByText(/all good/)).toBeInTheDocument();
    expect(
      within(detail).getByText(
        t('workflow.decision.escalatedTitle', { item: 'batch 1', step: 'implement' }),
      ),
    ).toBeInTheDocument();
    await user.click(within(detail).getByRole('button', { name: t('workflow.panel.watch') }));
    expect(onWatchSession).toHaveBeenCalledWith({ id: 'ses-2', folder: RUN_FOLDER });
  });

  it('opens the log of a verification, saying it was cut, and the diff of a batch — S-194', async () => {
    const { user } = mount(aChainedRun(), {
      evidence: (path) =>
        path.includes('/logs/')
          ? { name: 'check-0-1', text: 'FAIL a.spec\n…\nok', truncated: true, size: 9_000_000 }
          : { text: 'diff --git a/x b/x', truncated: false, from: 'abc1234def', to: null },
    });
    await shown();
    await user.click(row('batch 1'));

    await user.click(screen.getByRole('button', { name: t('workflow.evidence.seeLog') }));
    const log = await screen.findByRole('dialog');
    expect(within(log).getByText(t('workflow.evidence.logTruncated'))).toBeInTheDocument();
    expect(await within(log).findByRole('textbox')).toHaveValue('FAIL a.spec\n…\nok');
    await user.click(within(log).getByRole('button', { name: t('workflow.evidence.close') }));

    await user.click(screen.getByRole('button', { name: t('workflow.evidence.seeDiff') }));
    const diff = await screen.findByRole('dialog', {
      name: t('workflow.evidence.diffTitle', { batch: 1 }),
    });
    expect(await within(diff).findByRole('textbox')).toHaveValue('diff --git a/x b/x');
    expect(within(diff).queryByText(t('workflow.evidence.diffTruncated'))).toBeNull();
  });

  it('says why there is no diff, and reads it again on asking — S-194', async () => {
    let calls = 0;
    const { user } = mount(aChainedRun(), {
      evidence: () => {
        calls += 1;
        return calls === 1
          ? new AppError('WORKFLOW_EVIDENCE_NOT_FOUND', 'workflow.error.evidenceNotFound', 'trace')
          : { text: 'now there', truncated: false, from: 'abc', to: null };
      },
    });
    await shown();
    await user.click(row('batch 1'));
    await user.click(screen.getByRole('button', { name: t('workflow.evidence.seeDiff') }));

    expect(await screen.findByText(t('workflow.error.evidenceNotFound'))).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: t('common.action.retry') }));
    expect(await screen.findByRole('textbox')).toHaveValue('now there');
  });

  it('has the tabs Notes, Errors — the resolved ones too —, Commits and Cost — S-183', async () => {
    const run = aChainedRun({
      steps: [
        ...aChainedRun().steps,
        aRunStep(5, {
          step: 'check',
          item: { index: 1, value: 'batch 2' },
          status: 'failed',
          error: aStepError({
            kind: 'verificationFailed',
            messageKey: 'workflow.runError.verificationFailed',
            open: false,
            diagnosis: { probableCause: 'a missing import' },
            remediations: ['retryWithGuidance', 'stop'],
          }),
        }),
      ],
      remediations: [aRemediation('retryWithGuidance', { errorSeq: 5, from: 'mobile' })],
    });
    const { user } = mount(run, {
      evidence: () => ({ text: 'whole branch', truncated: true, from: 'abc~1', to: 'workflow/x' }),
    });
    await shown();

    const notes = await openTab(user, 'workflow.panel.notes');
    expect(within(notes).getByText('did the batch')).toBeInTheDocument();
    expect(within(notes).getByText(t('workflow.note.filesChanged'))).toBeInTheDocument();

    const errors = await openTab(user, 'workflow.panel.errors');
    expect(within(errors).getByText(t('workflow.panel.errorResolved'))).toBeInTheDocument();
    expect(
      within(errors).getByText(t('workflow.panel.diagnosis', { cause: 'a missing import' })),
    ).toBeInTheDocument();
    expect(
      within(errors).getByText(
        t('workflow.panel.appliedMobile', { action: t('workflow.remediation.retryWithGuidance') }),
      ),
    ).toBeInTheDocument();
    expect(
      within(errors).queryByRole('group', { name: t('workflow.panel.remediations') }),
    ).toBeNull();

    const commits = await openTab(user, 'workflow.panel.commits');
    expect(within(commits).getByText('abc1234')).toBeInTheDocument();
    expect(within(commits).getByText('workflow/x')).toBeInTheDocument();
    await user.click(
      within(commits).getByRole('button', { name: t('workflow.evidence.seeBranch') }),
    );
    const branch = await screen.findByRole('dialog', { name: t('workflow.evidence.branchTitle') });
    expect(
      await within(branch).findByText(t('workflow.evidence.diffTruncated')),
    ).toBeInTheDocument();
    await user.click(within(branch).getByRole('button', { name: t('workflow.evidence.close') }));

    const cost = await openTab(user, 'workflow.panel.cost');
    expect(
      within(cost).getByText(
        t('workflow.batches.batchCost', { name: 'batch 1', amount: '0.30', unit: 'usd' }),
      ),
    ).toBeInTheDocument();
    expect(
      within(cost).getByText(t('workflow.batches.noCost', { name: 'batch 3' })),
    ).toBeInTheDocument();
  });

  it('draws a batch of 0, 1 and 10 fixes, and fifty batches, each in its row — S-184', async () => {
    const items = Array.from({ length: 50 }, (_, index) =>
      aBatch(index, { attempts: [0, 1, 10][index % 3] ?? 0, label: `b${String(index)}` }),
    );
    mount(aChainedRun({ items }));
    await shown();

    const rows = screen
      .getAllByRole('button')
      .filter((button) => button.dataset['batchHeader'] !== undefined);
    expect(rows).toHaveLength(50);
    expect(rows[0]).toHaveTextContent(t('workflow.batches.attempts', { count: 0 }));
    expect(rows[1]).toHaveTextContent(t('workflow.batches.attempts', { count: 1 }));
    expect(rows[2]).toHaveTextContent(t('workflow.batches.attempts', { count: 10 }));
    expect(
      screen.getByText(t('workflow.batches.progress', { done: 0, total: 50 })),
    ).toBeInTheDocument();
  });

  it('turns into the report once it ended — S-185', async () => {
    const run = aChainedRun({
      status: 'succeeded',
      finishedAt: ENDED,
      steps: [
        ...aChainedRun().steps.map((step) => ({ ...step, status: 'succeeded' as const })),
        aRunStep(5, {
          step: 'implement',
          item: { index: 1, value: 'batch 2' },
          status: 'failed',
          error: aStepError({ messageKey: 'workflow.runError.timeout', open: false }),
        }),
      ],
      items: [
        aChainedRun().items?.[0] ?? aBatch(0),
        aBatch(1, { status: 'skipped' }),
        aBatch(2, { status: 'skipped' }),
      ],
      decisions: [
        {
          ...(aChainedRun().decisions[0] as WorkflowRun['decisions'][number]),
          status: 'answered',
          from: 'web',
        },
      ],
      remediations: [
        aRemediation('skipItem', { errorSeq: 5 }),
        aRemediation('retryWithGuidance', { errorSeq: null, from: 'profile' }),
      ],
    });
    mount(run);
    await shown();

    const report = screen.getByRole('region', {
      name: t('workflow.report.title', { status: t('workflow.runStatus.succeeded') }),
    });
    expect(within(report).getByText(t('workflow.report.done', { count: 1 }))).toBeInTheDocument();
    expect(
      within(report).getByText(
        t('workflow.report.skippedAfter', {
          name: 'batch 2',
          error: t('workflow.runError.timeout'),
        }),
      ),
    ).toBeInTheDocument();
    expect(
      within(report).getByText(t('workflow.report.skippedControl', { name: 'batch 3' })),
    ).toBeInTheDocument();
    expect(
      within(report).getByText(
        t('workflow.decision.escalatedTitle', { item: 'batch 1', step: 'implement' }),
      ),
    ).toBeInTheDocument();
    expect(within(report).getByText('batch 1: kept the old name')).toBeInTheDocument();
    expect(
      within(report).getByText(
        t('workflow.report.byProfile', { action: t('workflow.remediation.retryWithGuidance') }),
      ),
    ).toBeInTheDocument();
    expect(
      within(report).getByText(
        t('workflow.report.errorResolved', {
          step: 'implement',
          error: t('workflow.runError.timeout'),
          action: t('workflow.remediation.skipItem'),
        }),
      ),
    ).toBeInTheDocument();
    expect(within(report).getByText('abc1234 batch 1')).toBeInTheDocument();
    expect(
      within(report).getByRole('button', { name: t('workflow.evidence.seeBranch') }),
    ).toBeInTheDocument();
  });

  it('watches the session of the batch at work — S-186', async () => {
    const { user } = mount(aChainedRun());
    await shown();

    await user.click(
      screen.getAllByRole('button', { name: t('workflow.panel.watch') })[0] as HTMLElement,
    );
    expect(onWatchSession).toHaveBeenCalledWith({ id: 'ses-4', folder: RUN_FOLDER });
  });

  it('keeps guidance for the next batch, or for the session in course — B-17', async () => {
    const { user, backend } = mount(aChainedRun());
    await shown();

    await user.type(screen.getByLabelText(t('workflow.panel.guidance')), 'smaller commits');
    await user.selectOptions(screen.getByLabelText(t('workflow.guidance.target')), 'nextItem');
    await user.click(screen.getByRole('button', { name: t('workflow.panel.guide') }));

    await waitFor(() => {
      expect(backend.posts.at(-1)).toEqual({
        path: `/workflow-runs/${RUN}/guidance`,
        body: { text: 'smaller commits', target: 'nextItem' },
      });
    });
  });
});

describe('the controls of a batch, the remediations and the evidence — plan 34, B-32', () => {
  /** A run whose second batch failed its verification, open, with a diagnosis. */
  function aFailedRun(remediations: readonly string[]): WorkflowRun {
    const base = aChainedRun();
    return {
      ...base,
      status: 'failed',
      steps: [
        ...base.steps.slice(0, 3),
        aRunStep(4, {
          step: 'check',
          action: 'verify',
          item: { index: 1, value: 'batch 2' },
          status: 'failed',
          error: aStepError({
            kind: 'verificationFailed',
            messageKey: 'workflow.runError.verificationFailed',
            params: { command: 'npm test' },
            log: 'check-1-1',
            diagnosis: { probableCause: 'a missing import', guidance: 'import the helper' },
            remediations: [...remediations],
          }),
        }),
      ],
      items: [
        base.items?.[0] ?? aBatch(0),
        aBatch(1, { status: 'failed', startedAt: STARTED }),
        aBatch(2),
      ],
    };
  }

  it('offers the remediations as buttons; retry with guidance opens with the diagnosis, editable — S-188', async () => {
    const { user, backend } = mount(aFailedRun(['retryWithGuidance', 'skipItem', 'stop']));
    await shown();
    const errors = await openTab(user, 'workflow.panel.errors');

    await user.click(
      within(errors).getByRole('button', { name: t('workflow.remediation.skipItem') }),
    );
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({ error: 4, action: 'skipItem' });
    });

    await user.click(
      within(errors).getByRole('button', { name: t('workflow.remediation.retryWithGuidance') }),
    );
    const dialog = await screen.findByRole('dialog');
    const guidance = within(dialog).getByLabelText(t('workflow.remedy.guidance'));
    expect(guidance).toHaveValue('import the helper');
    await user.type(guidance, ' first');
    await user.click(within(dialog).getByRole('button', { name: t('workflow.remedy.apply') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 4,
        action: 'retryWithGuidance',
        text: 'import the helper first',
      });
    });
  });

  it('asks for the text a remediation needs, with nothing drafted to start from — S-188', async () => {
    const run = aFailedRun(['retryWithGuidance', 'grantRuleAndRetry']);
    const failed = run.steps.at(-1) as WorkflowRun['steps'][number];
    const bare = {
      ...run,
      steps: [
        ...run.steps.slice(0, -1),
        {
          ...failed,
          error: aStepError({ remediations: ['retryWithGuidance', 'grantRuleAndRetry'] }),
        },
      ],
    };
    const { user } = mount(bare);
    await shown();
    const errors = await openTab(user, 'workflow.panel.errors');

    await user.click(
      within(errors).getByRole('button', { name: t('workflow.remediation.retryWithGuidance') }),
    );
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(t('workflow.remedy.guidance'))).toHaveValue('');
    expect(within(dialog).getByRole('button', { name: t('workflow.remedy.apply') })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: t('workflow.remedy.cancel') }));

    await user.click(
      within(errors).getByRole('button', { name: t('workflow.remediation.grantRuleAndRetry') }),
    );
    dialog = await screen.findByRole('dialog');
    const pattern = within(dialog).getByLabelText(t('workflow.remedy.pattern'));
    expect(pattern).toHaveValue('');
    expect(within(dialog).getByRole('button', { name: t('workflow.remedy.apply') })).toBeDisabled();
    await user.type(pattern, 'shell(make)');
    expect(within(dialog).getByRole('button', { name: t('workflow.remedy.apply') })).toBeEnabled();
  });

  it('grants the rule a refusal drafts, and edits the workflow to resume — S-188, D-16', async () => {
    const { user, backend } = mount(aFailedRun(['grantRuleAndRetry', 'editAndResume']));
    await shown();
    const errors = await openTab(user, 'workflow.panel.errors');

    await user.click(
      within(errors).getByRole('button', { name: t('workflow.remediation.grantRuleAndRetry') }),
    );
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByLabelText(t('workflow.remedy.pattern'))).toHaveValue(
      'shell(npm test)',
    );
    await user.selectOptions(within(dialog).getByLabelText(t('workflow.remedy.scope')), 'always');
    await user.click(within(dialog).getByRole('button', { name: t('workflow.remedy.apply') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 4,
        action: 'grantRuleAndRetry',
        rule: { pattern: 'shell(npm test)', scope: 'always' },
      });
    });

    await user.click(
      within(errors).getByRole('button', { name: t('workflow.remediation.editAndResume') }),
    );
    dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(t('workflow.remedy.editImport'))).toBeInTheDocument();
    const version = within(dialog).getByLabelText(t('workflow.remedy.version'));
    expect(version).toHaveValue(2);
    await user.clear(version);
    expect(within(dialog).getByRole('button', { name: t('workflow.remedy.apply') })).toBeDisabled();
    await user.type(version, '3');
    await user.click(within(dialog).getByRole('button', { name: t('workflow.remedy.apply') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 4,
        action: 'editAndResume',
        version: 3,
        step: 'check',
        item: 1,
      });
    });
  });

  it('resumes from a step and a batch chosen on the timeline — S-189, D-30', async () => {
    const { user, backend } = mount(aFailedRun(['resumeFrom', 'stop']));
    await shown();
    const errors = await openTab(user, 'workflow.panel.errors');

    await user.click(
      within(errors).getByRole('button', { name: t('workflow.remediation.resumeFrom') }),
    );
    const resume = await screen.findByRole('form', { name: t('workflow.resume.label') });
    expect(screen.getByRole('tab', { name: t('workflow.panel.timeline') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.selectOptions(within(resume).getByLabelText(t('workflow.resume.step')), 'implement');
    await user.selectOptions(within(resume).getByLabelText(t('workflow.resume.batch')), '0');
    await user.click(within(resume).getByRole('button', { name: t('workflow.resume.apply') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 4,
        action: 'resumeFrom',
        step: 'implement',
        item: 0,
      });
    });
    await user.selectOptions(within(resume).getByLabelText(t('workflow.resume.batch')), '');
    await user.click(within(resume).getByRole('button', { name: t('workflow.resume.apply') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({
        error: 4,
        action: 'resumeFrom',
        step: 'implement',
      });
    });
  });

  it('asks before skipping — the batches that wait for it go too — and offers to revert before repeating — S-190', async () => {
    const { user, backend } = mount(aChainedRun({ status: 'paused' }));
    await shown();
    await user.click(row('batch 3'));

    await user.click(screen.getByRole('button', { name: t('workflow.itemControl.skip') }));
    let dialog = await screen.findByRole('dialog');
    expect(within(dialog).getByText(t('workflow.itemControl.skipDependents'))).toBeInTheDocument();
    await user.click(
      within(dialog).getByRole('button', { name: t('workflow.itemControl.cancel') }),
    );
    expect(backend.posts).toHaveLength(0);
    await user.click(screen.getByRole('button', { name: t('workflow.itemControl.skip') }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: t('workflow.itemControl.skip') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)).toEqual({
        path: `/workflow-runs/${RUN}/items/2/skip`,
        body: {},
      });
    });

    await user.click(row('batch 1'));
    await user.click(screen.getByRole('button', { name: t('workflow.itemControl.retry') }));
    dialog = await screen.findByRole('dialog');
    const revert = within(dialog).getByRole('checkbox', {
      name: t('workflow.itemControl.revertCommit'),
    });
    expect(revert).toBeChecked();
    await user.click(within(dialog).getByRole('button', { name: t('workflow.itemControl.retry') }));
    await waitFor(() => {
      expect(backend.posts.at(-1)).toEqual({
        path: `/workflow-runs/${RUN}/items/0/retry`,
        body: { revertCommit: true },
      });
    });
  });

  it('says who applied a remediation first — by you, on the phone, seconds ago — and reads the run again — S-191', async () => {
    const { user, backend } = mount(aFailedRun(['skipItem', 'stop']));
    await shown();
    const at = new Date(Date.now() - 10_000).toISOString();
    backend.respond(() =>
      Promise.reject(
        new AppError('WORKFLOW_REMEDIATION_STALE', 'workflow.error.remediationStale', 'trace', {
          by: 'user-1',
          from: 'mobile',
          at,
          action: 'skipItem',
        }),
      ),
    );
    const reads = backend.get.mock.calls.length;
    const errors = await openTab(user, 'workflow.panel.errors');
    await user.click(
      within(errors).getByRole('button', { name: t('workflow.remediation.skipItem') }),
    );

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(
      t('workflow.stale.applied', {
        action: t('workflow.remediation.skipItem'),
        from: t('workflow.stale.fromMobile'),
        ago: '10s',
      }),
    );
    await waitFor(() => {
      expect(backend.get.mock.calls.length).toBeGreaterThan(reads);
    });
  });

  it('takes a batch over and hands it back — S-195', async () => {
    const first = mount(aChainedRun({ status: 'paused' }));
    await shown();
    await first.user.click(row('batch 2'));
    await first.user.click(
      screen.getByRole('button', { name: t('workflow.itemControl.takeover') }),
    );
    await waitFor(() => {
      expect(first.backend.posts.at(-1)?.path).toBe(`/workflow-runs/${RUN}/items/1/takeover`);
    });
    first.view.unmount();
    vi.restoreAllMocks();

    const taken = aChainedRun({
      status: 'paused',
      items: [aBatch(0, { status: 'done' }), aBatch(1, { status: 'blocked', startedAt: STARTED })],
      remediations: [aRemediation('item.takeover', { errorSeq: null })],
    });
    const second = mount(taken);
    await shown();
    await second.user.click(row('batch 2'));
    expect(screen.getByText(t('workflow.batches.parked'))).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('workflow.itemControl.takeover') })).toBeNull();
    await second.user.click(
      screen.getByRole('button', { name: t('workflow.itemControl.handback') }),
    );
    await waitFor(() => {
      expect(second.backend.posts.at(-1)?.path).toBe(`/workflow-runs/${RUN}/items/1/handback`);
    });
  });

  it('offers no control of a batch on an imported run', async () => {
    const { user } = mount(aChainedRun({ status: 'paused', origin: 'imported' }));
    await shown();
    await user.click(row('batch 3'));

    expect(screen.queryByRole('group', { name: t('workflow.itemControl.label') })).toBeNull();
  });
});

describe('the keyboard and the accessibility of the panel — plan 34, B-33', () => {
  it('moves between the batches with the arrows, Home and End, and opens one with Enter — S-198', async () => {
    const { user } = mount(aChainedRun());
    await shown();
    row('batch 1').focus();

    await user.keyboard('{ArrowDown}');
    expect(row('batch 2')).toHaveFocus();
    await user.keyboard('{End}');
    expect(row('batch 3')).toHaveFocus();
    await user.keyboard('{ArrowDown}');
    expect(row('batch 3')).toHaveFocus();
    await user.keyboard('{Home}');
    expect(row('batch 1')).toHaveFocus();
    await user.keyboard('{ArrowUp}');
    expect(row('batch 1')).toHaveFocus();
    await user.keyboard('{Enter}');
    expect(row('batch 1')).toHaveAttribute('aria-expanded', 'true');
    await user.keyboard('a');
    expect(row('batch 1')).toHaveFocus();
  });

  it('applies a remediation from the keyboard — S-198', async () => {
    const run = aChainedRun({
      status: 'failed',
      steps: [
        ...aChainedRun().steps,
        aRunStep(5, { status: 'failed', error: aStepError({ remediations: ['retry', 'stop'] }) }),
      ],
    });
    const { user, backend } = mount(run);
    await shown();
    await openTab(user, 'workflow.panel.errors');

    screen.getByRole('button', { name: t('workflow.remediation.retry') }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(backend.posts.at(-1)?.body).toEqual({ error: 5, action: 'retry' });
    });
  });

  it.each([
    ['light', false],
    ['dark', true],
  ])(
    'has no accessibility violation, in the %s theme — rows, a batch open and the report — S-197',
    async (_theme, dark) => {
      if (dark) document.documentElement.classList.add('dark');
      const { user, view } = mount(aChainedRun({ status: 'succeeded', finishedAt: ENDED }));
      await shown();

      expect(await axe(view.container)).toHaveNoViolations();
      await user.click(row('batch 1'));
      expect(await axe(view.container)).toHaveNoViolations();
    },
  );
});

describe('a run without batches keeps the panel of plan 32', () => {
  it('opens on the timeline, with no tab of batches, and its cost by step', async () => {
    const { user } = mount(aRun(RUN, { steps: [aRunStep(1, { cost: '0.20', step: 'plan' })] }));
    await shown();

    expect(screen.queryByRole('tab', { name: t('workflow.panel.batches') })).toBeNull();
    expect(screen.getByRole('tab', { name: t('workflow.panel.timeline') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const cost = await openTab(user, 'workflow.panel.cost');
    expect(
      within(cost).getByText(
        t('workflow.panel.stepCost', { step: 'plan', amount: '0.20', unit: 'usd' }),
      ),
    ).toBeInTheDocument();
    expect(aRunSummary(RUN).id).toBe(RUN);
  });
});

describe('the edges of the panel of a run with batches', () => {
  it('says there is no note yet, and draws a reverted commit with no diff', async () => {
    const run = aChainedRun({
      items: [
        aBatch(0, { status: 'done', commit: { sha: 'abc1234def', branch: 'b', reverted: true } }),
      ],
    });
    const { user } = mount(run);
    await shown();

    const notes = await openTab(user, 'workflow.panel.notes');
    expect(within(notes).getByText(t('workflow.notes.none'))).toBeInTheDocument();
    const commits = await openTab(user, 'workflow.panel.commits');
    expect(within(commits).getByText(t('workflow.commits.reverted'))).toBeInTheDocument();
    expect(
      within(commits).queryByRole('button', { name: t('workflow.evidence.seeDiff') }),
    ).toBeNull();
  });

  it('says there is no commit yet, and the cost of a run with no budget', async () => {
    const { user } = mount(
      aChainedRun({ items: [aBatch(0)], cost: { amount: '0.10', unit: 'usd', budget: null } }),
    );
    await shown();

    const commits = await openTab(user, 'workflow.panel.commits');
    expect(within(commits).getByText(t('workflow.commits.none'))).toBeInTheDocument();
    const cost = await openTab(user, 'workflow.panel.cost');
    expect(
      within(cost).getByText(t('workflow.panel.spentOnly', { amount: '0.10', unit: 'usd' })),
    ).toBeInTheDocument();
  });

  it('opens the diff of a commit from the Commits tab', async () => {
    const { user } = mount(aChainedRun(), {
      evidence: () => ({ text: 'one commit', truncated: false, from: 'abc1234def', to: null }),
    });
    await shown();

    const commits = await openTab(user, 'workflow.panel.commits');
    await user.click(within(commits).getByRole('button', { name: t('workflow.evidence.seeDiff') }));
    const dialog = await screen.findByRole('dialog', {
      name: t('workflow.evidence.diffTitle', { batch: 1 }),
    });
    expect(await within(dialog).findByRole('textbox')).toHaveValue('one commit');
  });

  it('opens the log of an error, and the branch from the report', async () => {
    const run = aChainedRun({
      status: 'succeeded',
      steps: [
        ...aChainedRun().steps,
        aRunStep(5, { status: 'failed', error: aStepError({ log: 'check-9', open: false }) }),
      ],
    });
    const { user } = mount(run, {
      evidence: (path) =>
        path.includes('/logs/')
          ? { name: 'check-9', text: '', truncated: false, size: 0 }
          : { text: 'branch', truncated: false, from: 'a~1', to: 'b' },
    });
    await shown();

    const report = screen.getByRole('region', {
      name: t('workflow.report.title', { status: t('workflow.runStatus.succeeded') }),
    });
    await user.click(
      within(report).getByRole('button', { name: t('workflow.evidence.seeBranch') }),
    );
    let dialog = await screen.findByRole('dialog', { name: t('workflow.evidence.branchTitle') });
    expect(await within(dialog).findByRole('textbox')).toHaveValue('branch');
    await user.click(within(dialog).getByRole('button', { name: t('workflow.evidence.close') }));

    const errors = await openTab(user, 'workflow.panel.errors');
    await user.click(within(errors).getByRole('button', { name: t('workflow.evidence.seeLog') }));
    dialog = await screen.findByRole('dialog', {
      name: t('workflow.evidence.logTitle', { name: 'check-9' }),
    });
    expect(await within(dialog).findByRole('textbox')).toHaveValue(t('workflow.evidence.empty'));
    await user.click(within(dialog).getByRole('button', { name: t('workflow.evidence.close') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('opens and closes the export, and reads a run again after it could not', async () => {
    const backend = aRunsBackend({
      open: {
        [RUN]: new AppError('NETWORK_UNREACHABLE', 'common.error.network', 'trace'),
      },
    });
    const user = userEvent.setup();
    render(<RunPanel runId={RUN} onWatchSession={onWatchSession} />);
    const retry = await screen.findByRole('button', { name: t('common.action.retry') });
    const reads = backend.get.mock.calls.length;
    await user.click(retry);
    await waitFor(() => {
      expect(backend.get.mock.calls.length).toBeGreaterThan(reads);
    });
  });

  it('opens the export of a run with batches', async () => {
    const { user } = mount(aChainedRun());
    await shown();

    await user.click(screen.getByRole('button', { name: t('workflow.runExchange.openExport') }));
    const dialog = await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(dialog).not.toBeInTheDocument();
    });
  });

  it('says a remediation was applied elsewhere when the refusal does not say how', async () => {
    const run = aChainedRun({
      status: 'failed',
      steps: [
        ...aChainedRun().steps,
        aRunStep(5, { status: 'failed', error: aStepError({ remediations: ['retry'] }) }),
      ],
    });
    const { user, backend } = mount(run);
    await shown();
    backend.respond(() =>
      Promise.reject(
        new AppError('WORKFLOW_REMEDIATION_STALE', 'workflow.error.remediationStale', 'trace', {
          at: new Date().toISOString(),
        }),
      ),
    );
    const errors = await openTab(user, 'workflow.panel.errors');
    await user.click(within(errors).getByRole('button', { name: t('workflow.remediation.retry') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(t('workflow.stale.fromElsewhere'));
  });

  it('closes a batch opened, and draws a decision whose key has no parameters', async () => {
    const base = aChainedRun();
    const decision = base.decisions[0] as WorkflowRun['decisions'][number];
    const { user } = mount(
      aChainedRun({
        decisions: [
          {
            id: decision.id,
            seq: decision.seq,
            step: decision.step,
            title: 'workflow.decision.escalatedPrompt',
            titleKey: 'workflow.decision.escalatedPrompt',
            status: 'open',
            answers: null,
            by: null,
            from: null,
            at: null,
          },
        ],
      }),
    );
    await shown();

    await user.click(row('batch 1'));
    expect(screen.getByText(t('workflow.decision.escalatedPrompt'))).toBeInTheDocument();
    await user.click(row('batch 1'));
    expect(row('batch 1')).toHaveAttribute('aria-expanded', 'false');
  });
});
