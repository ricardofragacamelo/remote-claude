import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { DecisionLink, DecisionsNavBadge, DecisionsScreen } from '@/features/decisions';
import { useDecisionDrafts } from '@/features/decisions/store/decision-drafts.store';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import type { DecisionViewPayload } from '@remote-claude/contracts';
import { aDecisionPayload, aProjectedPayload } from '../../../support/decisions';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { render, translator } from '../../../support/render';

const t = translator('en');

/** A button outside every card. */
const OUTSIDE = 'outside';

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

/** The backend of the box, in memory: what waits, what was answered, and how an answer is met. */
function aBox(open: DecisionViewPayload[], recent: DecisionViewPayload[] = []) {
  const answers: { id: string; body: unknown }[] = [];
  const seen: string[] = [];
  let answerWith: (id: string) => Promise<unknown> = (id) => {
    const decision = open.find((item) => item.id === id) ?? aDecisionPayload(id);
    return Promise.resolve({
      ...decision,
      status: 'answered',
      answeredBy: 'user',
      answeredFrom: 'web',
      answeredAt: new Date().toISOString(),
    });
  };
  vi.spyOn(api, 'get').mockImplementation(((path: string) => {
    if (path === '/decisions?status=open') {
      return Promise.resolve({ items: open, open: open.length, nextCursor: null });
    }
    if (path.startsWith('/decisions?status=recent')) {
      return Promise.resolve({ items: recent, open: open.length, nextCursor: null });
    }
    const id = decodeURIComponent(path.replace('/decisions/', ''));
    const found = [...open, ...recent].find((item) => item.id === id);
    return found === undefined
      ? Promise.reject(new AppError('DECISION_NOT_FOUND', 'decision.error.notFound', 't'))
      : Promise.resolve(found);
  }) as never);
  vi.spyOn(api, 'post').mockImplementation(((path: string, body: unknown) => {
    const id = decodeURIComponent(path.split('/')[2] ?? '');
    if (path.endsWith('/seen')) {
      seen.push(id);
      return Promise.resolve(undefined);
    }
    if (path === '/decisions/answer-batch') {
      const ids = (body as { ids: string[] }).ids;
      return Promise.resolve({
        outcomes: ids.map((each) => ({
          id: each,
          outcome: 'answered',
          decision: { ...aDecisionPayload(each), status: 'answered' },
        })),
      });
    }
    answers.push({ id, body });
    return answerWith(id);
  }) as never);

  return {
    answers,
    seen,
    respond(next: (id: string) => Promise<unknown>) {
      answerWith = next;
    },
  };
}

const onOpenSession = vi.fn();

beforeEach(() => {
  useDecisionDrafts.setState({ drafts: {} });
});

afterEach(() => {
  vi.restoreAllMocks();
  onOpenSession.mockClear();
});

describe('the decision box — plan 31, F2', () => {
  it('lists what waits in its groups, and counts it on the navigation — S-71', async () => {
    aBox([
      aDecisionPayload('run-1', { title: 'Merge the batch?' }),
      aProjectedPayload('r1'),
      aDecisionPayload('item-1', { blocks: 'item', title: 'Skip the flaky test?' }),
    ]);
    render(
      <>
        <DecisionsNavBadge />
        <DecisionsScreen onOpenSession={onOpenSession} />
      </>,
    );

    const groups = await screen.findAllByRole('heading', { level: 2 });
    expect(groups.map((heading) => heading.textContent)).toEqual([
      t('decisions.group.run', { count: 1 }),
      t('decisions.group.session', { count: 1 }),
      t('decisions.group.item', { count: 1 }),
    ]);
    expect(
      await screen.findByLabelText(t('decisions.screen.badge', { count: 3 })),
    ).toHaveTextContent('3');
  });

  it('says what would appear here when nothing waits — S-72', async () => {
    aBox([]);
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    expect(await screen.findByText(t('decisions.empty.title'))).toBeInTheDocument();
    expect(screen.getByText(t('decisions.empty.body'))).toBeInTheDocument();
  });

  it('marks the recommended option with why, and answers with what was chosen — S-73', async () => {
    const box = aBox([aDecisionPayload('d1')]);
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    expect(await screen.findByText(t('decisions.card.recommended'))).toBeInTheDocument();
    expect(
      screen.getByText(
        t('decisions.card.why', {
          why: 'it is tested',
          confidence: t('decisions.confidence.high'),
        }),
      ),
    ).toBeInTheDocument();
    expect(
      screen.getByText(t('decisions.card.consequence', { consequence: 'deploys' })),
    ).toBeInTheDocument();
    const answer = screen.getByRole('button', { name: t('decisions.card.answer') });
    expect(answer).toBeDisabled();

    await user.click(screen.getByRole('radio', { name: /Right/ }));
    await user.click(answer);

    await waitFor(() => {
      expect(box.answers).toEqual([
        { id: 'd1', body: { answers: [{ questionId: 'q1', selected: ['b'] }] } },
      ]);
    });
    expect(await screen.findByText(t('decisions.recent.title', { count: 1 }))).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/Answered by you/);
    expect(screen.queryByRole('button', { name: t('decisions.card.answer') })).toBeNull();
  });

  it('says only how sure a recommendation is when it has no why — plan 34, D-91', async () => {
    const base = aDecisionPayload('d1');
    const [question] = base.questions;
    aBox([
      {
        ...base,
        questions: [
          {
            ...(question as NonNullable<typeof question>),
            recommendation: { option: 'b', why: ' ', confidence: 'medium' },
          },
        ],
      },
    ]);
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    expect(
      await screen.findByText(
        t('decisions.card.sure', { confidence: t('decisions.confidence.medium') }),
      ),
    ).toBeInTheDocument();
    expect(screen.queryByText(/^Why:/)).toBeNull();
  });

  it('starts the text of an option from its prefill, and needs it to answer — S-74', async () => {
    const base = aDecisionPayload('d1');
    aBox([
      aDecisionPayload('d1', {
        questions: [
          {
            ...base.questions[0]!,
            options: [
              {
                id: 'fix',
                label: 'Fix it',
                description: null,
                consequence: null,
                needsText: true,
                prefill: 'retry the step',
              },
              {
                id: 'skip',
                label: 'Skip',
                description: null,
                consequence: null,
                needsText: false,
                prefill: null,
              },
            ],
            recommendation: null,
          },
        ],
      }),
    ]);
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    await user.click(await screen.findByRole('radio', { name: /Fix it/ }));
    const text = screen.getByRole('textbox', { name: t('decisions.card.text') });
    expect(text).toHaveValue('retry the step');
    await user.clear(text);
    expect(screen.getByRole('button', { name: t('decisions.card.answer') })).toBeDisabled();
    await user.type(text, 'try once more');
    expect(screen.getByRole('button', { name: t('decisions.card.answer') })).toBeEnabled();
  });

  it('chooses with a digit and answers with Enter only with the focus inside the card — S-75', async () => {
    const box = aBox([aDecisionPayload('d1')]);
    const user = userEvent.setup();
    render(
      <>
        <button type="button">{OUTSIDE}</button>
        <DecisionsScreen onOpenSession={onOpenSession} />
      </>,
    );

    await screen.findByText('Decision d1');
    await user.click(screen.getByRole('button', { name: OUTSIDE }));
    await user.keyboard('2');
    expect(screen.getByRole('radio', { name: /Right/ })).not.toBeChecked();

    screen.getByRole('radio', { name: /Left/ }).focus();
    await user.keyboard('2');
    expect(screen.getByRole('radio', { name: /Right/ })).toBeChecked();
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(box.answers).toHaveLength(1);
    });
  });

  it('says it was answered on the phone, withdrawn, or keeps the draft when the network failed — S-76, S-77', async () => {
    const box = aBox([aDecisionPayload('d1'), aDecisionPayload('d2'), aDecisionPayload('d3')]);
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);
    await screen.findByText('Decision d1');

    const answerIn = async (id: string) => {
      const card = screen.getByRole('article', { name: `Decision ${id}` });
      await user.click(within(card).getByRole('radio', { name: /Right/ }));
      await user.click(within(card).getByRole('button', { name: t('decisions.card.answer') }));
      return card;
    };

    box.respond(() =>
      Promise.reject(
        new AppError('DECISION_ALREADY_ANSWERED', 'decision.error.alreadyAnswered', 't', {
          answeredFrom: 'mobile',
          answeredBy: 'user',
          answeredAt: new Date().toISOString(),
        }),
      ),
    );
    expect(await within(await answerIn('d1')).findByRole('status')).toHaveTextContent(
      /on the phone/,
    );

    box.respond(() =>
      Promise.reject(
        new AppError('DECISION_GONE', 'decision.error.gone', 't', { reason: 'superseded' }),
      ),
    );
    expect(await within(await answerIn('d2')).findByRole('status')).toHaveTextContent(
      t('decisions.outcome.superseded'),
    );

    box.respond(() =>
      Promise.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't')),
    );
    const failed = await answerIn('d3');
    expect(await within(failed).findByRole('alert')).toHaveTextContent(t('common.error.offline'));
    expect(within(failed).getByRole('radio', { name: /Right/ })).toBeChecked();
    expect(within(failed).getByRole('button', { name: t('decisions.card.answer') })).toBeEnabled();
  });

  it('offers to accept every recommendation, lists them and asks first — S-79', async () => {
    const box = aBox([aDecisionPayload('d1'), aDecisionPayload('d2'), aProjectedPayload('r1')]);
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    await user.click(
      await screen.findByRole('button', { name: t('decisions.batch.action', { count: 2 }) }),
    );
    const dialog = await screen.findByRole('dialog');
    expect(
      within(dialog)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['Decision d1', 'Decision d2']);
    await user.click(within(dialog).getByRole('button', { name: t('decisions.batch.cancel') }));
    expect(box.answers).toEqual([]);

    await user.click(
      screen.getByRole('button', { name: t('decisions.batch.action', { count: 2 }) }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('decisions.batch.confirm'),
      }),
    );
    expect(
      await screen.findByText(t('decisions.batchOutcome.answered', { title: 'Decision d1' })),
    ).toBeInTheDocument();
  });

  it('keeps saying how each one ended when the batch emptied the box — D-14', async () => {
    aBox([aDecisionPayload('d1'), aDecisionPayload('d2')]);
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    await user.click(
      await screen.findByRole('button', { name: t('decisions.batch.action', { count: 2 }) }),
    );
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('decisions.batch.confirm'),
      }),
    );

    expect(await screen.findByText(t('decisions.empty.title'))).toBeInTheDocument();
    expect(
      screen.getByText(t('decisions.batchOutcome.answered', { title: 'Decision d2' })),
    ).toBeInTheDocument();
  });

  it('shows the answered ones folded, and opens the session of a request — B-13, B-14', async () => {
    aBox(
      [aProjectedPayload('r1')],
      [
        aDecisionPayload('old', {
          status: 'answered',
          answeredBy: 'user',
          answeredFrom: 'mobile',
          answeredAt: '2026-12-06T12:00:00.000Z',
        }),
      ],
    );
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    expect(await screen.findByText(t('decisions.recent.title', { count: 1 }))).toBeInTheDocument();
    await user.click(screen.getAllByRole('button', { name: t('decisions.card.openSession') })[0]!);
    expect(onOpenSession).toHaveBeenCalledWith({ folder: '/srv/app', sessionId: 'ses-1' });
  });
});

describe('a request a workflow answers, in the box — plan 35, B-22', () => {
  /** The projected decision of [requestId], its request carrying what a workflow did with it. */
  function answering(requestId: string, extra: Record<string, unknown>): DecisionViewPayload {
    const projected = aProjectedPayload(requestId);
    return { ...projected, request: { ...projected.request, ...extra } } as DecisionViewPayload;
  }

  it('marks the request a workflow is answering, and gives the one handed back its recommendation — S-107', async () => {
    aBox([
      answering('r1', {
        handedOver: {
          reason: 'unsure',
          recommendation: null,
        },
      }),
      answering('r2', { handledBy: { workflowId: 'w', workflowName: 'deps' } }),
    ]);
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    // The box draws them in the order the server sends: the one being answered last (D-06).
    expect(
      await screen.findByText(t('permission.workflow.handling', { workflow: 'deps' })),
    ).toBeInTheDocument();
    expect(screen.getByText(t('permission.handedOver.unsure'))).toBeInTheDocument();
  });
});

describe('a decision by its link — S-80', () => {
  it('marks an open one seen, shows how an answered one ended, and says when there is none', async () => {
    const box = aBox(
      [aDecisionPayload('d1')],
      [aDecisionPayload('d2', { status: 'superseded', closedReason: 'run stopped' })],
    );
    const { unmount } = render(<DecisionLink decisionId="d1" onOpenSession={onOpenSession} />);
    expect(await screen.findByText('Decision d1')).toBeInTheDocument();
    await waitFor(() => {
      expect(box.seen).toEqual(['d1']);
    });
    unmount();

    const second = render(<DecisionLink decisionId="d2" onOpenSession={onOpenSession} />);
    expect(await screen.findByText(t('decisions.outcome.superseded'))).toBeInTheDocument();
    second.unmount();

    render(<DecisionLink decisionId="nope" onOpenSession={onOpenSession} />);
    expect(await screen.findByText(t('decisions.missing.title'))).toBeInTheDocument();
    expect(box.seen).toEqual(['d1']);
  });
});

describe('a request of a session, answered from the box — D-26', () => {
  let socket: LiveSocket;

  beforeEach(() => {
    socket = aLiveSocket();
  });

  afterEach(() => {
    socket.close();
  });

  const replay = (requestId: string, sessionId = 'ses-1') =>
    socket.receive(
      {
        v: 1,
        id: 'srv-a',
        kind: 'ack',
        type: 'session.attached',
        ts: '2026-12-06T12:00:00.000Z',
        correlationId: socket.lastSent('session.attach')?.['id'],
        payload: { sessionId, replayed: 0, oldestAvailableSeq: 0, gap: false },
      },
      {
        v: 1,
        id: `req-${requestId}`,
        kind: 'request',
        type: 'permission.requested',
        ts: '2026-12-06T12:00:00.000Z',
        sessionId,
        payload: aProjectedPayload(requestId, sessionId).request,
      },
    );

  it('attaches only to answer, sends the answer to the frame, and lets go — S-78, S-103', async () => {
    aBox([aProjectedPayload('r1')]);
    socket.connect();
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    await user.click(await screen.findByRole('button', { name: t('permission.question.decline') }));
    expect(socket.lastSent('session.attach')).toBeUndefined();
    await user.click(screen.getByRole('button', { name: t('permission.question.declineConfirm') }));

    await waitFor(() => {
      expect(socket.lastSent('session.attach')).toMatchObject({ payload: { sessionId: 'ses-1' } });
    });
    replay('r1');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toMatchObject({
        correlationId: 'req-r1',
        payload: { requestId: 'r1', decision: 'deny' },
      });
    });
    socket.receive({
      v: 1,
      id: 'srv-r',
      kind: 'event',
      type: 'permission.resolved',
      ts: '2026-12-06T12:00:01.000Z',
      sessionId: 'ses-1',
      seq: 1,
      payload: { requestId: 'r1', decision: 'deny', auto: false },
    });

    expect(await screen.findByText(t('decisions.request.sent'))).toBeInTheDocument();
    await waitFor(() => {
      expect(socket.lastSent('session.detach')).toMatchObject({ payload: { sessionId: 'ses-1' } });
    });
  });

  it('says the request is gone when it expired between the attach and the answer, and lets go — S-104', async () => {
    aBox([aProjectedPayload('r2')]);
    socket.connect();
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    await user.click(await screen.findByRole('button', { name: t('permission.question.decline') }));
    await user.click(screen.getByRole('button', { name: t('permission.question.declineConfirm') }));
    await waitFor(() => {
      expect(socket.lastSent('session.attach')).toBeDefined();
    });
    replay('r2');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toBeDefined();
    });
    act(() => {
      socket.receive({
        v: 1,
        id: 'srv-e',
        kind: 'error',
        type: 'error',
        ts: '2026-12-06T12:00:02.000Z',
        correlationId: socket.lastSent('permission.resolve')?.['id'],
        payload: {
          code: 'PERMISSION_REQUEST_EXPIRED',
          messageKey: 'permission.error.expired',
          traceId: 't',
          httpEquivalent: 410,
        },
      });
    });

    expect(await screen.findByText(t('decisions.request.gone'))).toBeInTheDocument();
    await waitFor(() => {
      expect(socket.lastSent('session.detach')).toBeDefined();
    });
  });

  it('says what the server refused, and names each request by where it came from', async () => {
    const plan = { ...aProjectedPayload('r3', 'ses-3'), source: 'plan' };
    const tool = { ...aProjectedPayload('r4', 'ses-4'), source: 'permission' };
    aBox([aProjectedPayload('r2'), plan, tool]);
    socket.connect();
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);

    expect(
      await screen.findByRole('article', { name: t('decisions.source.plan') }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('article', { name: t('decisions.source.permission') }),
    ).toBeInTheDocument();
    const question = screen.getByRole('article', { name: t('decisions.source.question') });
    await user.click(
      within(question).getByRole('button', { name: t('permission.question.decline') }),
    );
    await user.click(
      within(question).getByRole('button', { name: t('permission.question.declineConfirm') }),
    );
    await waitFor(() => {
      expect(socket.lastSent('session.attach')).toBeDefined();
    });
    replay('r2');
    await waitFor(() => {
      expect(socket.lastSent('permission.resolve')).toBeDefined();
    });
    socket.receive({
      v: 1,
      id: 'srv-x',
      kind: 'error',
      type: 'error',
      ts: '2026-12-06T12:00:02.000Z',
      correlationId: socket.lastSent('permission.resolve')?.['id'],
      payload: {
        code: 'PERMISSION_NOT_OWNED',
        messageKey: 'permission.error.notOwned',
        traceId: 't',
        httpEquivalent: 403,
      },
    });

    expect(await within(question).findByRole('alert')).toBeInTheDocument();
  });

  it('adds a decision that opens while the box is on screen — S-68', async () => {
    aBox([]);
    socket.connect();
    render(<DecisionsScreen onOpenSession={onOpenSession} />);
    await screen.findByText(t('decisions.empty.title'));

    await waitFor(() => {
      expect(socket.lastSent('decision.follow')).toBeDefined();
    });
    socket.receive(
      {
        v: 1,
        id: 'srv-f',
        kind: 'ack',
        type: 'decision.following',
        ts: '2026-12-06T12:00:00.000Z',
        correlationId: socket.lastSent('decision.follow')?.['id'],
        payload: { followId: 'f1' },
      },
      {
        v: 1,
        id: 'srv-o',
        kind: 'event',
        type: 'decision.opened',
        ts: '2026-12-06T12:00:00.000Z',
        seq: 1,
        payload: { followId: 'f1', decision: aDecisionPayload('live', { title: 'A new one' }) },
      },
    );

    expect(await screen.findByText('A new one')).toBeInTheDocument();

    // A hole in the seq: the box is read again (S-69).
    const reads = vi.mocked(api.get).mock.calls.length;
    socket.receive({
      v: 1,
      id: 'srv-g',
      kind: 'event',
      type: 'decision.opened',
      ts: '2026-12-06T12:00:00.000Z',
      seq: 5,
      payload: { followId: 'f1', decision: aDecisionPayload('late') },
    });
    await waitFor(() => {
      expect(vi.mocked(api.get).mock.calls.length).toBeGreaterThan(reads);
    });
  });
});
