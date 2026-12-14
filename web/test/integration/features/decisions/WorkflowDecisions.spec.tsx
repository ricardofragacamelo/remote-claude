import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { DecisionViewPayload } from '@remote-claude/contracts';

import { DecisionsScreen } from '@/features/decisions';
import { useDecisionDrafts } from '@/features/decisions/store/decision-drafts.store';
import { api } from '@/shared/api/api';
import { aDecisionPayload } from '../../../support/decisions';
import { renderRouted, translator } from '../../../support/render';

const t = translator('en');

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

/** A decision a run opened, for run-1. */
function aWorkflowDecision(
  id: string,
  overrides: Partial<DecisionViewPayload> = {},
): DecisionViewPayload {
  return aDecisionPayload(id, {
    source: 'workflow',
    sourceRef: { runId: 'run-1', workflow: 'Batches', step: 'plan', seq: 2 },
    ...overrides,
  });
}

/** The list a planner proposes, as a `decision.request` of kind `list` opens it (S-192). */
const LIST = aWorkflowDecision('d-list', {
  title: 'The batches',
  questions: [
    {
      id: 'batches',
      prompt: 'Run these batches?',
      kind: 'list',
      options: [],
      allowOther: false,
      recommendation: null,
      items: ['models', 'routes', 'screens'],
      itemsMax: 3,
    },
  ],
});

/** An escalated error, its options the remediations, as the engine writes it (S-193). */
const ESCALATED = aWorkflowDecision('d-escalated', {
  title: 'workflow.decision.escalatedTitle',
  titleKey: 'workflow.decision.escalatedTitle',
  titleParams: { item: 'routes', step: 'check', error: 'verificationFailed' },
  questions: [
    {
      id: 'remediation',
      prompt: 'workflow.decision.escalatedPrompt',
      promptKey: 'workflow.decision.escalatedPrompt',
      kind: 'single',
      allowOther: false,
      options: ['retryWithGuidance', 'skipItem', 'stop'].map((name) => ({
        id: name,
        label: `workflow.remediation.${name}`,
        labelKey: `workflow.remediation.${name}`,
        description: null,
        consequence: `workflow.consequence.${name}`,
        consequenceKey: `workflow.consequence.${name}`,
        needsText: name === 'retryWithGuidance',
        prefill: name === 'retryWithGuidance' ? 'import the helper' : null,
      })),
      recommendation: {
        option: 'retryWithGuidance',
        why: 'a missing import',
        confidence: 'high',
        text: 'import the helper',
      },
    },
  ],
  evidence: [
    { kind: 'verification', ref: 'check-1-4' },
    { kind: 'diff', ref: '1' },
    { kind: 'other', ref: 'x' },
  ],
});

/** The box over [open], answering what is sent, and the log and diff of run-1. */
function aBox(open: DecisionViewPayload[]) {
  const answers: { id: string; body: unknown }[] = [];
  vi.spyOn(api, 'get').mockImplementation(((path: string) => {
    if (path === '/decisions?status=open') {
      return Promise.resolve({
        items: open,
        open: open.length,
        nextCursor: null,
      });
    }
    if (path.startsWith('/decisions?status=recent')) {
      return Promise.resolve({
        items: [],
        open: open.length,
        nextCursor: null,
      });
    }
    if (path === '/workflow-runs/run-1/logs/check-1-4') {
      return Promise.resolve({
        name: 'check-1-4',
        text: 'FAIL\n…',
        truncated: true,
        size: 5,
      });
    }
    if (path === '/workflow-runs/run-1/diff?item=1') {
      return Promise.resolve({
        text: '+ added',
        truncated: false,
        from: 'abc',
        to: null,
      });
    }
    return new Promise(() => undefined);
  }) as never);
  vi.spyOn(api, 'post').mockImplementation(((path: string, body: unknown) => {
    const id = decodeURIComponent(path.split('/')[2] ?? '');
    if (path.endsWith('/seen')) {
      return Promise.resolve(undefined);
    }
    answers.push({ id, body });
    const decision = open.find((item) => item.id === id) ?? aDecisionPayload(id);
    return Promise.resolve({
      ...decision,
      status: 'answered',
      answeredBy: 'user',
      answeredFrom: 'web',
    });
  }) as never);
  return { answers };
}

beforeEach(() => {
  useDecisionDrafts.setState({ drafts: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the decisions of the chained work, in the box — plan 34, B-32', () => {
  it('shows the batches of a planner to cut, reorder and rename, and answers with the list approved — S-192', async () => {
    const { answers } = aBox([LIST]);
    const user = userEvent.setup();
    renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);

    const card = await screen.findByRole('article', { name: 'The batches' });
    expect(
      within(card).getByText(t('decisions.list.countOf', { count: 3, max: 3 })),
    ).toBeInTheDocument();
    await user.click(
      within(card).getByRole('button', {
        name: t('workflow.listField.remove', { number: 2 }),
      }),
    );
    await user.click(
      within(card).getByRole('button', {
        name: t('workflow.listField.up', { number: 2 }),
      }),
    );
    const first = within(card).getByLabelText(t('workflow.listField.item', { number: 1 }));
    await user.clear(first);
    await user.type(first, 'all screens');
    const answer = within(card).getByRole('button', {
      name: t('decisions.card.answer'),
    });
    expect(answer).toBeDisabled();
    await user.click(within(card).getByRole('radio', { name: t('decisions.list.approve') }));
    await user.click(answer);

    await waitFor(() => {
      expect(answers).toEqual([
        {
          id: 'd-list',
          body: {
            answers: [
              {
                questionId: 'batches',
                selected: ['approve'],
                items: ['all screens', 'models'],
              },
            ],
          },
        },
      ]);
    });
  });

  it('cannot approve an empty list, nor one past the ceiling; rejecting needs nothing — S-192', async () => {
    const tooMany = aWorkflowDecision('d-many', {
      title: 'Too many',
      questions: [
        {
          ...(LIST.questions[0] as DecisionViewPayload['questions'][number]),
          items: ['a', 'b', 'c', 'd'],
          itemsNotice: 'tooMany',
        },
      ],
    });
    const { answers } = aBox([tooMany]);
    const user = userEvent.setup();
    renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);

    const card = await screen.findByRole('article', { name: 'Too many' });
    expect(within(card).getByText(t('decisions.list.tooMany', { max: 3 }))).toBeInTheDocument();
    expect(within(card).getByRole('radio', { name: t('decisions.list.approve') })).toBeDisabled();
    await user.click(
      within(card).getByRole('button', {
        name: t('workflow.listField.remove', { number: 4 }),
      }),
    );
    expect(within(card).getByRole('radio', { name: t('decisions.list.approve') })).toBeEnabled();
    for (let left = 3; left > 0; left -= 1) {
      await user.click(
        within(card).getByRole('button', {
          name: t('workflow.listField.remove', { number: 1 }),
        }),
      );
    }
    expect(within(card).getByRole('radio', { name: t('decisions.list.approve') })).toBeDisabled();
    // A digit on an answer chooses it, as on any card.
    within(card)
      .getByRole('radio', { name: t('decisions.list.reject') })
      .focus();
    await user.keyboard('2');
    await user.click(within(card).getByRole('button', { name: t('decisions.card.answer') }));
    await waitFor(() => {
      expect(answers[0]?.body).toEqual({
        answers: [{ questionId: 'batches', selected: ['reject'] }],
      });
    });
  });

  it('says an empty proposal cannot run, and counts a list with no ceiling — S-192', async () => {
    const empty = aWorkflowDecision('d-empty', {
      title: 'Nothing proposed',
      questions: [
        {
          id: 'batches',
          prompt: 'Run these batches?',
          kind: 'list',
          options: [],
          allowOther: false,
          recommendation: null,
          items: [],
          itemsNotice: 'empty',
        },
      ],
    });
    aBox([empty]);
    renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);

    const card = await screen.findByRole('article', {
      name: 'Nothing proposed',
    });
    expect(within(card).getByText(t('decisions.list.empty'))).toBeInTheDocument();
    expect(within(card).getByText(t('decisions.list.count', { count: 0 }))).toBeInTheDocument();
    expect(within(card).getByRole('radio', { name: t('decisions.list.approve') })).toBeDisabled();
  });

  it('draws a remediation with each consequence and the recommended one marked, in the person’s words — S-193', async () => {
    const { answers } = aBox([ESCALATED]);
    const user = userEvent.setup();
    renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);

    const title = t('workflow.decision.escalatedTitle', {
      item: 'routes',
      step: 'check',
    });
    const card = await screen.findByRole('article', { name: title });
    expect(within(card).getByText(t('workflow.decision.escalatedPrompt'))).toBeInTheDocument();
    for (const name of ['retryWithGuidance', 'skipItem', 'stop']) {
      expect(
        within(card).getByText(
          t('decisions.card.consequence', {
            consequence: t(`workflow.consequence.${name}`),
          }),
        ),
      ).toBeInTheDocument();
    }
    const recommended = within(card)
      .getByRole('radio', {
        name: new RegExp(t('workflow.remediation.retryWithGuidance')),
      })
      .closest('label');
    expect(recommended).toHaveTextContent(t('decisions.card.recommended'));

    await user.click(
      within(card).getByRole('radio', {
        name: new RegExp(t('workflow.remediation.retryWithGuidance')),
      }),
    );
    expect(within(card).getByRole('textbox', { name: t('decisions.card.text') })).toHaveValue(
      'import the helper',
    );
    await user.click(within(card).getByRole('button', { name: t('decisions.card.answer') }));
    await waitFor(() => {
      expect(answers[0]?.body).toEqual({
        answers: [
          {
            questionId: 'remediation',
            selected: ['retryWithGuidance'],
            text: 'import the helper',
          },
        ],
      });
    });
  });

  it('opens the log, saying it was cut, and the diff of the batch — S-194', async () => {
    aBox([ESCALATED]);
    const user = userEvent.setup();
    const view = renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: t('decisions.card.seeLog') }));
    let dialog = await screen.findByRole('dialog');
    expect(
      await within(dialog).findByText(t('workflow.evidence.logTruncated')),
    ).toBeInTheDocument();
    expect(within(dialog).getByRole('textbox')).toHaveValue('FAIL\n…');
    expect(await axe(dialog)).toHaveNoViolations();
    await user.click(
      within(dialog).getByRole('button', {
        name: t('workflow.evidence.close'),
      }),
    );

    await user.click(screen.getByRole('button', { name: t('decisions.card.seeDiff') }));
    dialog = await screen.findByRole('dialog', {
      name: t('workflow.evidence.diffTitle', { batch: 2 }),
    });
    expect(await within(dialog).findByRole('textbox')).toHaveValue('+ added');
    // What the web does not know how to open is said as text.
    expect(
      screen.getByText(t('decisions.card.evidenceRef', { kind: 'other', ref: 'x' })),
    ).toBeInTheDocument();
    expect(view.container).toBeInTheDocument();
  });

  it('shows the evidence of a run as text on a decision that is not a run’s', async () => {
    aBox([
      aDecisionPayload('d-plain', {
        evidence: [{ kind: 'verification', ref: 'check-1' }],
      }),
    ]);
    renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);

    expect(
      await screen.findByText(
        t('decisions.card.evidenceRef', {
          kind: 'verification',
          ref: 'check-1',
        }),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: t('decisions.card.seeLog') })).toBeNull();
  });

  it('has no accessibility violation, with a list and a remediation in the box — S-197', async () => {
    aBox([LIST, ESCALATED]);
    const view = renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);
    await screen.findByRole('article', { name: 'The batches' });

    expect(await axe(view.container)).toHaveNoViolations();
  });
});

describe('a decision of a run, on its flow — plan 36, B-26', () => {
  it('opens the panel of the run on the flow, the step of the decision chosen — S-131', async () => {
    aBox([LIST]);
    const view = renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);
    const card = await screen.findByRole('article', { name: 'The batches' });

    await userEvent
      .setup()
      .click(within(card).getByRole('link', { name: t('decisions.card.seeInFlow') }));

    await waitFor(() => {
      expect(view.path()).toBe('/workflows/runs/run-1');
    });
    expect(view.search()).toEqual({ tab: 'flow', node: 'plan' });
  });

  it('offers no flow for a decision that names no step', async () => {
    aBox([aWorkflowDecision('d-bare', { title: 'Bare', sourceRef: { runId: 'run-1' } })]);
    renderRouted(<DecisionsScreen onOpenSession={vi.fn()} />);
    const card = await screen.findByRole('article', { name: 'Bare' });
    expect(within(card).queryByRole('link', { name: t('decisions.card.seeInFlow') })).toBeNull();
  });
});
