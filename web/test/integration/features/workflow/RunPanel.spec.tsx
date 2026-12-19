import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { WorkflowRun } from '@remote-claude/contracts';

import { RunPanel } from '@/features/workflow';
import type { Locale } from '@/shared/i18n';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { render, translator } from '../../../support/render';
import {
  aHeldReply,
  aRefusal,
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

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

const onWatchSession = vi.fn();

/** The panel of [run], over a backend that holds it. */
function mount(
  run: WorkflowRun | ReturnType<typeof aRefusal> | 'never',
  options: RunsBackendOptions = {},
  locale: Locale = 'en',
) {
  const backend = aRunsBackend({ open: { [RUN]: run }, ...options });
  const view = render(<RunPanel runId={RUN} onWatchSession={onWatchSession} />, locale);
  return { backend, view };
}

/** The panel once its run is read. */
async function shown(): Promise<void> {
  await screen.findByRole('tablist');
}

async function openTab(name: string): Promise<HTMLElement> {
  await userEvent.setup().click(screen.getByRole('tab', { name: t(name) }));
  return screen.getByRole('tabpanel');
}

/** The value of a term of the head. */
function head(term: string): string {
  const dt = screen.getByText(t(term), { selector: 'dt' });
  return dt.nextElementSibling?.textContent ?? '';
}

/** The labels of the controls, in order. */
function controls(): string[] {
  const names = ['pause', 'resume', 'stop', 'abort', 'continue'].map((key) =>
    t(`workflow.control.${key}`),
  );
  return screen
    .queryAllByRole('button')
    .map((button) => button.textContent ?? '')
    .filter((text) => names.includes(text));
}

/** A run whose second step failed with what explains it, an error that offers what this build knows and one it does not. */
function aFailedRun(overrides: Partial<WorkflowRun> = {}): WorkflowRun {
  return aRun(RUN, {
    status: 'failed',
    steps: [
      aRunStep(1, { step: 'plan', status: 'succeeded' }),
      aRunStep(2, {
        step: 'review',
        status: 'failed',
        error: aStepError({
          messageKey: 'workflow.runError.timeout',
          details: 'exit 1: tests failed',
          remediations: ['retry', 'teleport'],
        }),
      }),
      aRunStep(3, {
        step: 'notify',
        status: 'failed',
        error: aStepError({
          messageKey: 'workflow.runError.deliveryFailed',
          open: false,
        }),
      }),
    ],
    ...overrides,
  });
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
});

describe('the panel of one run — plan 32, B-38', () => {
  it('heads with the state, the duration, the cost against the budget and the decisions waiting — S-199', async () => {
    mount(
      aRun(RUN, {
        durationMs: 125_000,
        cost: { amount: '0.75', unit: 'usd', budget: '2.00' },
        decisions: [
          {
            id: 'd1',
            seq: 1,
            step: 'review',
            title: 'Merge?',
            status: 'open',
            answers: null,
            by: null,
            from: null,
            at: null,
          },
          {
            id: 'd2',
            seq: 1,
            step: 'review',
            title: 'Deploy?',
            status: 'answered',
            answers: [],
            by: 'user-1',
            from: 'web',
            at: null,
          },
        ],
      }),
    );
    await shown();

    expect(head('workflow.panel.status')).toBe(t('workflow.runStatus.running'));
    expect(head('workflow.panel.duration')).toBe('2m 05s');
    expect(head('workflow.panel.spent')).toBe(
      t('workflow.panel.spentOf', {
        amount: '0.75',
        budget: '2.00',
        unit: 'usd',
      }),
    );
    expect(head('workflow.panel.waiting')).toBe(t('workflow.panel.waitingCount', { count: 1 }));
  });

  it('moves the head live, and a step in its place — S-199, S-200', async () => {
    mount(aRun(RUN, { steps: [aRunStep(1, { step: 'plan', status: 'running' })] }));
    const watch = aWorkflowWatch(live);
    await shown();
    await waitFor(() => {
      expect(watch.asked()).toBe(true);
    });
    await watch.watching();

    watch.runUpdated(
      aRunSummary(RUN, {
        status: 'paused',
        cost: { amount: '1.10', unit: 'usd', budget: null },
      }),
    );
    await waitFor(() => {
      expect(head('workflow.panel.status')).toBe(t('workflow.runStatus.paused'));
    });
    expect(head('workflow.panel.spent')).toBe(
      t('workflow.panel.spentOnly', { amount: '1.10', unit: 'usd' }),
    );

    watch.stepUpdated(RUN, aRunStep(1, { step: 'plan', status: 'succeeded' }));
    watch.stepUpdated(RUN, aRunStep(2, { step: 'review', status: 'running' }));
    expect(
      await screen.findByText(
        t('workflow.panel.step', {
          seq: 2,
          step: 'review',
          status: t('workflow.stepStatus.running'),
        }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(
        t('workflow.panel.step', {
          seq: 1,
          step: 'plan',
          status: t('workflow.stepStatus.succeeded'),
        }),
      ),
    ).toBeInTheDocument();
  });

  it('lists every step in order, opened for its prompt, output and error — S-200', async () => {
    const user = userEvent.setup();
    mount(
      aRun(RUN, {
        steps: [
          aRunStep(1, {
            step: 'plan',
            prompt: 'Plan the change',
            output: { files: 2 },
          }),
          aRunStep(2, {
            step: 'review',
            status: 'failed',
            error: aStepError({
              messageKey: 'workflow.runError.sessionFailed',
            }),
          }),
          aRunStep(3, { step: 'odd', status: 'teleporting' as never }),
        ],
      }),
    );
    await shown();

    const items = within(screen.getByRole('tabpanel')).getAllByRole('listitem');
    expect(items.map((item) => item.querySelector('summary')?.textContent)).toEqual([
      t('workflow.panel.step', {
        seq: 1,
        step: 'plan',
        status: t('workflow.stepStatus.succeeded'),
      }),
      t('workflow.panel.step', {
        seq: 2,
        step: 'review',
        status: t('workflow.stepStatus.failed'),
      }),
      t('workflow.panel.step', {
        seq: 3,
        step: 'odd',
        status: t('workflow.stepStatus.unknown'),
      }),
    ]);

    await user.click(screen.getByText(/#1 plan/));
    const prompt = screen.getByRole('region', {
      name: t('workflow.panel.prompt'),
    });
    expect(prompt).toHaveTextContent('Plan the change');
    expect(screen.getByRole('region', { name: t('workflow.panel.output') })).toHaveTextContent(
      '"files": 2',
    );
    await user.click(screen.getByText(/#2 review/));
    expect(screen.getByRole('note')).toHaveTextContent(t('workflow.runError.sessionFailed'));
    // A step with no prompt, output nor error opens on nothing more.
    expect(within(items[1] as HTMLElement).queryByRole('region')).toBeNull();
  });

  it('says who answered each answer step, and why one went back to the person — plan 35, S-108', async () => {
    const user = userEvent.setup();
    const answer = (seq: number, output: Record<string, unknown>) =>
      aRunStep(seq, {
        step: `answer${String(seq)}`,
        action: 'question.answer',
        output,
      });
    mount(
      aRun(RUN, {
        steps: [
          answer(1, { answeredBy: 'fixed' }),
          answer(2, { answeredBy: 'responder', confidence: 'high' }),
          answer(3, { answeredBy: 'person' }),
          answer(4, { answeredBy: 'responder', handedOver: 'lowConfidence' }),
          answer(5, { answeredBy: 'nobody' }),
        ],
      }),
    );
    await shown();

    for (const seq of [1, 2, 3, 4, 5]) {
      await user.click(screen.getByText(new RegExp(`#${String(seq)} answer`)));
    }

    expect(screen.getAllByRole('status').map((line) => line.textContent)).toEqual([
      t('workflow.answered.fixed'),
      t('workflow.answered.responder'),
      t('workflow.answered.person'),
      t('workflow.answered.handedOver', {
        reason: t('permission.handedOver.lowConfidence'),
      }),
    ]);
  });

  it('says no step has started yet', async () => {
    mount(aRun(RUN, { steps: [] }));

    expect(await screen.findByText(t('workflow.panel.noSteps'))).toBeInTheDocument();
  });

  it('offers the remediations of an open error as buttons, held while one is applied — S-201', async () => {
    const user = userEvent.setup();
    const { backend } = mount(aFailedRun());
    const held = aHeldReply();
    backend.respond(held.reply);
    await shown();
    const errors = await openTab('workflow.panel.errors');

    const at = (step: string, key: string) =>
      t('workflow.panel.errorAt', { step, message: t(key) });
    expect(within(errors).getByText(at('review', 'workflow.runError.timeout'))).toBeInTheDocument();
    expect(within(errors).getByText('exit 1: tests failed')).toBeInTheDocument();
    // An error that waits for nothing offers nothing.
    expect(
      within(errors).getByText(at('notify', 'workflow.runError.deliveryFailed')),
    ).toBeInTheDocument();
    const retry = within(errors).getByRole('button', {
      name: t('workflow.remediation.retry'),
    });
    const unknown = within(errors).getByRole('button', {
      name: t('workflow.remediation.unknown'),
    });
    // Only the remediations offered, beside "see in the flow" on each error (plan 36, B-26).
    expect(within(errors).getAllByRole('button', { name: t('workflow.flow.see') })).toHaveLength(2);
    expect(within(errors).getAllByRole('button')).toHaveLength(4);

    await user.click(retry);
    expect(backend.posts).toEqual([
      {
        path: `/workflow-runs/${RUN}/remediations`,
        body: { error: 2, action: 'retry' },
      },
    ]);
    await waitFor(() => {
      expect(retry).toBeDisabled();
    });
    expect(unknown).toBeDisabled();

    act(() => {
      held.release(aRunSummary(RUN, { status: 'running' }));
    });
    await waitFor(() => {
      expect(retry).toBeEnabled();
    });
  });

  it('says why a remediation was refused — S-201', async () => {
    const user = userEvent.setup();
    const { backend } = mount(aFailedRun());
    backend.respond(() =>
      Promise.reject(aRefusal('WORKFLOW_RUN_STATE_CONFLICT', 'workflow.error.remediationStale')),
    );
    await shown();
    const errors = await openTab('workflow.panel.errors');

    await user.click(
      within(errors).getByRole('button', {
        name: t('workflow.remediation.retry'),
      }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflow.error.remediationStale'),
    );
  });

  it('says a remediation was applied, from the phone or the web, and on another screen too — S-204', async () => {
    mount(
      aFailedRun({
        remediations: [
          aRemediation('retry', { errorSeq: 3, from: 'web' }),
          aRemediation('teleport', { errorSeq: 3, from: 'web' }),
        ],
      }),
    );
    const watch = aWorkflowWatch(live);
    await shown();
    const errors = await openTab('workflow.panel.errors');

    // The last one applied to an error is the one said.
    expect(within(errors).getByRole('status')).toHaveTextContent(
      t('workflow.panel.appliedWeb', {
        action: t('workflow.remediation.unknown'),
      }),
    );

    await waitFor(() => {
      expect(watch.asked()).toBe(true);
    });
    await watch.watching();
    watch.remediationApplied(RUN, aRemediation('stop', { errorSeq: 2, from: 'mobile' }));

    expect(
      await within(errors).findByText(
        t('workflow.panel.appliedMobile', {
          action: t('workflow.remediation.stop'),
        }),
      ),
    ).toBeInTheDocument();
  });

  it('says a run had no errors', async () => {
    mount(aRun(RUN, { steps: [aRunStep(1)] }));
    await shown();

    expect(
      within(await openTab('workflow.panel.errors')).getByText(t('workflow.panel.noErrors')),
    ).toBeInTheDocument();
  });

  it('offers the controls of the state: pause going, resume paused, continue stopped — S-203', async () => {
    const cases: [Partial<WorkflowRun>, string[]][] = [
      [{ status: 'running' }, ['pause', 'stop', 'abort']],
      [{ status: 'waiting' }, ['pause', 'stop', 'abort']],
      [{ status: 'paused' }, ['resume', 'stop', 'abort']],
      [
        {
          status: 'running',
          position: {
            step: 'a',
            seq: 1,
            item: null,
            attempt: 1,
            since: '2026-12-06T12:00:00Z',
            hold: { kind: 'pause', by: 'person' },
          },
        },
        ['resume', 'stop', 'abort'],
      ],
      [{ status: 'stopped' }, ['continue']],
      [{ status: 'queued' }, ['stop']],
      [{ status: 'succeeded' }, []],
      [{ status: 'archived' as never }, []],
    ];
    for (const [overrides, expected] of cases) {
      const { view } = mount(aRun(RUN, overrides));
      await shown();
      expect(controls()).toEqual(expected.map((key) => t(`workflow.control.${key}`)));
      view.unmount();
      vi.restoreAllMocks();
    }
  });

  it('says a state this build does not know as such', async () => {
    mount(aRun(RUN, { status: 'archived' as never }));
    await shown();

    expect(head('workflow.panel.status')).toBe(t('workflow.runStatus.unknown'));
  });

  it('applies a control at once, holding the controls while it goes — S-203', async () => {
    const user = userEvent.setup();
    const { backend } = mount(aRun(RUN));
    const held = aHeldReply();
    backend.respond(held.reply);
    await shown();

    const pause = screen.getByRole('button', {
      name: t('workflow.control.pause'),
    });
    await user.click(pause);
    expect(backend.posts).toEqual([{ path: `/workflow-runs/${RUN}/pause`, body: {} }]);
    await waitFor(() => {
      expect(pause).toBeDisabled();
    });
    expect(screen.getByRole('button', { name: t('workflow.control.stop') })).toBeDisabled();

    act(() => {
      held.fail(aRefusal('WORKFLOW_RUN_STATE_CONFLICT', 'workflow.error.runStateConflict'));
    });
    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflow.error.runStateConflict'),
    );
    expect(pause).toBeEnabled();
  });

  it('asks before aborting, and aborts only when confirmed — S-203', async () => {
    const user = userEvent.setup();
    const { backend } = mount(aRun(RUN));
    await shown();

    await user.click(screen.getByRole('button', { name: t('workflow.control.abort') }));
    let dialog = await screen.findByRole('dialog', {
      name: t('workflow.abort.title'),
    });
    expect(dialog).toHaveTextContent(t('workflow.abort.description'));
    // The destructive action is not where the focus lands.
    expect(
      within(dialog).getByRole('button', { name: t('workflow.abort.confirm') }),
    ).not.toHaveFocus();
    await user.click(within(dialog).getByRole('button', { name: t('workflow.abort.cancel') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    await user.click(screen.getByRole('button', { name: t('workflow.control.abort') }));
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(backend.posts).toEqual([]);

    await user.click(screen.getByRole('button', { name: t('workflow.control.abort') }));
    dialog = await screen.findByRole('dialog');
    await user.click(within(dialog).getByRole('button', { name: t('workflow.abort.confirm') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(backend.posts).toEqual([{ path: `/workflow-runs/${RUN}/abort`, body: {} }]);
  });

  it('opens the session of the step in course, or of the last one — S-205', async () => {
    const user = userEvent.setup();
    const { view } = mount(
      aRun(RUN, {
        position: {
          step: 'plan',
          seq: 1,
          item: null,
          attempt: 1,
          since: '2026-12-06T12:00:00Z',
        },
        steps: [
          aRunStep(1, { session: aStepSession('ses-1') }),
          aRunStep(2, { session: aStepSession('ses-2') }),
        ],
      }),
    );
    await shown();
    await user.click(screen.getByRole('button', { name: t('workflow.panel.watch') }));
    expect(onWatchSession).toHaveBeenLastCalledWith({
      id: 'ses-1',
      folder: RUN_FOLDER,
    });
    view.unmount();

    mount(
      aRun(RUN, {
        status: 'failed',
        position: null,
        steps: [
          aRunStep(1, { session: aStepSession('ses-1') }),
          aRunStep(2, { session: aStepSession('ses-2') }),
        ],
      }),
    );
    await shown();
    await user.click(screen.getByRole('button', { name: t('workflow.panel.watch') }));
    expect(onWatchSession).toHaveBeenLastCalledWith({
      id: 'ses-2',
      folder: RUN_FOLDER,
    });
  });

  it('offers no "Watch" without a session, nor with one whose folder is not known — S-205', async () => {
    const runs = [
      aRun(RUN, { steps: [] }),
      aRun(RUN, { steps: [aRunStep(1)] }),
      aRun(RUN, {
        steps: [aRunStep(1, { session: aStepSession('ses-1', null) })],
      }),
      aRun(RUN, {
        steps: [
          aRunStep(1, {
            session: { id: 'ses-1', conversation: null, title: null },
          }),
        ],
      }),
    ];
    for (const run of runs) {
      const { view } = mount(run);
      await shown();
      expect(screen.queryByRole('button', { name: t('workflow.panel.watch') })).toBeNull();
      expect(screen.queryByRole('textbox', { name: t('workflow.panel.guidance') })).toBeNull();
      view.unmount();
      vi.restoreAllMocks();
    }
  });

  it('sends guidance to the step in course, and empties the field once taken', async () => {
    const user = userEvent.setup();
    const { backend } = mount(
      aRun(RUN, { steps: [aRunStep(1, { session: aStepSession('ses-1') })] }),
    );
    await shown();

    const field = screen.getByRole('textbox', {
      name: t('workflow.panel.guidance'),
    });
    const send = screen.getByRole('button', {
      name: t('workflow.panel.guide'),
    });
    expect(send).toBeDisabled();
    await user.type(field, '   ');
    expect(send).toBeDisabled();
    await user.clear(field);
    await user.type(field, 'Use the staging database');
    await user.click(send);

    expect(backend.posts).toEqual([
      {
        path: `/workflow-runs/${RUN}/guidance`,
        body: { text: 'Use the staging database', target: 'current' },
      },
    ]);
    await waitFor(() => {
      expect(field).toHaveValue('');
    });
  });

  it('keeps the guidance and says why when it was refused', async () => {
    const user = userEvent.setup();
    const { backend } = mount(
      aRun(RUN, {
        status: 'waiting',
        steps: [aRunStep(1, { session: aStepSession('ses-1') })],
      }),
    );
    backend.respond(() =>
      Promise.reject(aRefusal('WORKFLOW_RUN_STATE_CONFLICT', 'workflow.error.runStateConflict')),
    );
    await shown();

    const field = screen.getByRole('textbox', {
      name: t('workflow.panel.guidance'),
    });
    await user.type(field, 'Hurry{Enter}');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('workflow.error.runStateConflict'),
    );
    expect(field).toHaveValue('Hurry');
  });

  it('offers no guidance to a paused run, but still "Watch"', async () => {
    mount(
      aRun(RUN, {
        status: 'paused',
        steps: [aRunStep(1, { session: aStepSession('ses-1') })],
      }),
    );
    await shown();

    expect(screen.getByRole('button', { name: t('workflow.panel.watch') })).toBeInTheDocument();
    expect(screen.queryByRole('textbox', { name: t('workflow.panel.guidance') })).toBeNull();
  });

  it('lists the decisions, waiting or answered and from where', async () => {
    mount(
      aRun(RUN, {
        decisions: [
          {
            id: 'd1',
            seq: 1,
            step: 's',
            title: 'Merge?',
            status: 'open',
            answers: null,
            by: null,
            from: null,
            at: null,
          },
          {
            id: 'd2',
            seq: 1,
            step: 's',
            title: 'Ship?',
            status: 'answered',
            answers: [],
            by: 'u',
            from: 'mobile',
            at: null,
          },
          {
            id: 'd3',
            seq: 1,
            step: 's',
            title: 'Tag?',
            status: 'answered',
            answers: [],
            by: 'u',
            from: 'web',
            at: null,
          },
        ],
      }),
    );
    await shown();
    const decisions = await openTab('workflow.panel.decisions');

    expect(
      within(decisions)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      t('workflow.panel.decisionWaiting', { title: 'Merge?' }),
      t('workflow.panel.decisionAnswered', {
        title: 'Ship?',
        from: t('workflow.panel.fromMobile'),
      }),
      t('workflow.panel.decisionAnswered', {
        title: 'Tag?',
        from: t('workflow.panel.fromWeb'),
      }),
    ]);
  });

  it('says the run asked for no decision', async () => {
    mount(aRun(RUN));
    await shown();

    expect(
      within(await openTab('workflow.panel.decisions')).getByText(t('workflow.panel.noDecisions')),
    ).toBeInTheDocument();
  });

  it('says what each step cost, and the run in all', async () => {
    mount(
      aRun(RUN, {
        cost: { amount: '0.90', unit: 'usd', budget: null },
        steps: [aRunStep(1, { step: 'plan', cost: '0.30' }), aRunStep(2, { step: 'free' })],
      }),
    );
    await shown();
    const cost = await openTab('workflow.panel.cost');

    expect(
      within(cost)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([
      t('workflow.panel.stepCost', {
        step: 'plan',
        amount: '0.30',
        unit: 'usd',
      }),
      t('workflow.panel.spentOnly', { amount: '0.90', unit: 'usd' }),
    ]);
  });

  it('reads the run@1 text only when its tab is opened, and shows it read only — S-202', async () => {
    const { backend } = mount(aRun(RUN), {
      text: 'format: remote-claude/run@1\nid: run-1\n',
    });
    await shown();
    expect(backend.bytes).not.toHaveBeenCalled();

    const text = await openTab('workflow.panel.text');

    const shownText = await within(text).findByLabelText(t('workflow.panel.text'));
    expect(shownText).toHaveTextContent('format: remote-claude/run@1');
    expect(shownText).toHaveAttribute('aria-readonly', 'true');
    expect(backend.bytes).toHaveBeenCalledWith(`/workflow-runs/${RUN}/text`);
  });

  it('holds the place of the text while it comes, and tries again when it failed — S-202', async () => {
    const user = userEvent.setup();
    const { view } = mount(aRun(RUN), { text: 'never' });
    await shown();
    const text = await openTab('workflow.panel.text');
    expect(within(text).getByLabelText(t('workflow.panel.textLoading'))).toBeInTheDocument();
    view.unmount();
    vi.restoreAllMocks();

    const next = mount(aRun(RUN), { text: aRefusal() });
    await shown();
    const failed = await openTab('workflow.panel.text');
    expect(await within(failed).findByRole('alert')).toHaveTextContent(
      t('common.error.unexpected'),
    );
    await user.click(within(failed).getByRole('button', { name: t('common.action.retry') }));
    await waitFor(() => {
      expect(next.backend.bytes).toHaveBeenCalledTimes(2);
    });
  });

  it('holds the place of the run while it is read, and says why it could not be', async () => {
    const { view } = mount('never');
    expect(screen.getByLabelText(t('workflow.panel.loading'))).toBeInTheDocument();
    view.unmount();
    vi.restoreAllMocks();

    mount(aRefusal('WORKFLOW_RUN_NOT_FOUND', 'workflow.error.runNotFound'));
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t('workflow.error.runNotFound'));
    expect(alert).toHaveTextContent('trace-wf-1');
  });

  it('speaks Portuguese', async () => {
    const pt = translator('pt-BR');
    mount(aRun(RUN, { status: 'paused' }), {}, 'pt-BR');

    expect(
      await screen.findByRole('tab', { name: pt('workflow.panel.timeline') }),
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: pt('workflow.control.resume') })).toBeInTheDocument();
    expect(screen.getByText(pt('workflow.runStatus.paused'))).toBeInTheDocument();
  });

  it('has no accessibility violation, with its controls, its errors and the abort asked', async () => {
    const user = userEvent.setup();
    const { view } = mount(
      aFailedRun({
        status: 'running',
        steps: [...aFailedRun().steps, aRunStep(4, { session: aStepSession('ses-4') })],
      }),
    );
    await shown();
    expect(await axe(view.container)).toHaveNoViolations();

    await openTab('workflow.panel.errors');
    expect(await axe(view.container)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: t('workflow.control.abort') }));
    expect(await axe(await screen.findByRole('dialog'))).toHaveNoViolations();
  });
});

describe('"Fix with the assistant" of a run that failed — plan 41, B-14', () => {
  const ask = () => screen.queryByRole('button', { name: t('workflow.panel.askAssistant') });
  const failed = (more: Partial<WorkflowRun> = {}, error = aStepError()) =>
    aRun(RUN, {
      status: 'failed',
      steps: [aRunStep(1, { step: 'check', status: 'failed', error })],
      ...more,
    });

  /** The panel of [run], with an assistant to ask. */
  async function panel(run: WorkflowRun) {
    aRunsBackend({ open: { [RUN]: run } });
    const onAskAssistant = vi.fn();
    render(
      <RunPanel runId={RUN} onWatchSession={onWatchSession} onAskAssistant={onAskAssistant} />,
    );
    await shown();
    return onAskAssistant;
  }

  it('carries the run, its workflow and version, and no way back when the error takes none — S-78, S-98', async () => {
    const run = failed({}, aStepError({ remediations: ['retry', 'stop'] }));
    const onAskAssistant = await panel(run);
    await userEvent.click(ask() as HTMLElement);
    expect(onAskAssistant).toHaveBeenCalledWith({
      runId: RUN,
      workflowId: run.workflow.id,
      version: run.workflow.version,
      resume: null,
    });
  });

  it('carries the way back to resume when the error takes a newer version — S-97', async () => {
    const run = failed({}, aStepError({ remediations: ['editAndResume', 'stop'] }));
    const onAskAssistant = await panel(run);
    await userEvent.click(ask() as HTMLElement);
    expect(onAskAssistant.mock.calls[0]?.[0]).toMatchObject({
      resume: { runId: RUN, error: 1, step: 'check', version: run.workflow.version, item: null },
    });
  });

  it('is offered for a run that stopped with an error', async () => {
    await panel(failed({ status: 'stopped' }));
    expect(ask()).toBeVisible();
  });

  it.each([
    ['that went well', { status: 'succeeded', steps: [aRunStep(1)] }],
    ['still going', { status: 'running' }],
    ['stopped with no error', { status: 'stopped', steps: [aRunStep(1)] }],
    ['imported', { origin: 'imported' }],
    ['of no workflow here', { workflow: { id: null, name: 'x', version: 1, hash: '' } }],
  ] as [string, Partial<WorkflowRun>][])(
    'is not offered for a run %s — S-80, S-102',
    async (_, more) => {
      await panel(failed(more));
      expect(ask()).toBeNull();
    },
  );
});
