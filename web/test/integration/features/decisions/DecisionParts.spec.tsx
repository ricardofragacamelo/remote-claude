import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { DecisionLink, DecisionsNavBadge, DecisionsScreen } from '@/features/decisions';
import { DecisionOutcome } from '@/features/decisions/components/DecisionOutcome';
import { DecisionQuestionField } from '@/features/decisions/components/DecisionQuestionField';
import { RecommendationBatch } from '@/features/decisions/components/RecommendationBatch';
import {
  EMPTY_DRAFT,
  choose,
  typed,
  withItems,
  withOther,
} from '@/features/decisions/lib/decision-answers';
import { toDecision } from '@/features/decisions/services/decision.service';
import type { DecisionQuestion } from '@/features/decisions/types/decision';
import * as auth from '@/features/auth';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { logger } from '@/shared/logging/logger';
import { aDecisionPayload } from '../../../support/decisions';
import { render, translator } from '../../../support/render';

const t = translator('en');
const NOW = new Date('2026-12-06T12:00:10.000Z');

afterEach(() => {
  vi.restoreAllMocks();
});

describe('how a decision ended, on its card — S-76, S-77', () => {
  it('says each end in its words', () => {
    const offline = new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't');
    const cases = [
      [{ kind: 'answered', decision: null, from: 'web', at: null, byDeadline: true }, /deadline/],
      [{ kind: 'gone', reason: 'cancelled' }, t('decisions.outcome.cancelled')],
      [{ kind: 'gone', reason: 'expired' }, t('decisions.outcome.expired')],
      [{ kind: 'gone', reason: 'whatever' }, t('decisions.outcome.superseded')],
      [{ kind: 'invalid' }, t('decision.error.answerInvalid')],
      [{ kind: 'failed', error: offline }, t('common.error.offline')],
    ] as const;

    for (const [end, text] of cases) {
      const { unmount } = render(<DecisionOutcome end={end} now={NOW} />);
      expect(screen.getByText(text)).toBeInTheDocument();
      unmount();
    }
  });
});

/** A field with its draft kept, as the card keeps it. */
function Field({ question }: { readonly question: DecisionQuestion }): React.JSX.Element {
  const [draft, setDraft] = useState(EMPTY_DRAFT);

  return (
    <DecisionQuestionField
      question={question}
      draft={draft}
      disabled={false}
      onChoose={(option) => {
        setDraft(choose(draft, question, option));
      }}
      onText={(text) => {
        setDraft(typed(draft, question.id, text));
      }}
      onOther={(other) => {
        setDraft(withOther(draft, question, other));
      }}
      onItems={(items) => {
        setDraft(withItems(draft, question.id, items));
      }}
      onKey={() => false}
    />
  );
}

describe('one question of a decision — D-04', () => {
  const base = toDecision(aDecisionPayload('d1')).questions[0]!;

  it('takes several options with checkboxes, and a free answer where allowed', async () => {
    const user = userEvent.setup();
    render(<Field question={{ ...base, kind: 'multi', allowOther: true, recommendation: null }} />);

    await user.click(screen.getByRole('checkbox', { name: /Left/ }));
    await user.click(screen.getByRole('checkbox', { name: /Right/ }));
    await user.type(screen.getByRole('textbox', { name: t('decisions.card.other') }), 'mine');

    expect(screen.getByRole('checkbox', { name: /Left/ })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: /Right/ })).toBeChecked();
    await user.clear(screen.getByRole('textbox', { name: t('decisions.card.other') }));
    expect(screen.getByRole('textbox', { name: t('decisions.card.other') })).toHaveValue('');
  });

  it('offers yes and no on a confirm, a text area on a text, and nothing on a kind it does not know', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<Field question={{ ...base, kind: 'confirm', options: [] }} />);
    await user.click(screen.getByRole('radio', { name: t('decisions.confirm.no') }));
    expect(screen.getByRole('radio', { name: t('decisions.confirm.no') })).toBeChecked();
    unmount();

    const second = render(
      <Field question={{ ...base, kind: 'text', options: [], recommendation: null }} />,
    );
    await user.type(screen.getByRole('textbox', { name: t('decisions.card.text') }), 'go');
    expect(screen.getByRole('textbox', { name: t('decisions.card.text') })).toHaveValue('go');
    second.unmount();

    render(<Field question={{ ...base, kind: null, options: [] }} />);
    expect(screen.getByText(t('decisions.card.unknownKind'))).toBeInTheDocument();
  });
});

describe('the edges of the box', () => {
  it('shows no counter before the sign-in — D-17', () => {
    vi.spyOn(auth, 'useAuth').mockReturnValue({ isAuthenticated: false } as never);
    const { container } = render(<DecisionsNavBadge />);

    expect(container).toBeEmptyDOMElement();
  });

  it('offers to read the box again when it failed, and reads it — S-72', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockRejectedValue(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't'));
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: t('common.action.retry') }));
    expect(get.mock.calls.length).toBeGreaterThan(2);
  });

  it('shows the error of a link that could not be read, and logs a "seen" that failed', async () => {
    vi.spyOn(api, 'get').mockImplementation(((path: string) =>
      path === '/decisions/bad'
        ? Promise.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't'))
        : Promise.resolve(aDecisionPayload('d1'))) as never);
    vi.spyOn(api, 'post').mockRejectedValue(new Error('down'));
    const warn = vi.spyOn(logger, 'warn');

    const { unmount } = render(<DecisionLink decisionId="bad" onOpenSession={vi.fn()} />);
    expect(await screen.findByText(t('common.error.offline'))).toBeInTheDocument();
    unmount();

    render(<DecisionLink decisionId="d1" onOpenSession={vi.fn()} />);
    await waitFor(() => {
      expect(warn).toHaveBeenCalledWith(
        expect.objectContaining({ op: 'decision.seen', decisionId: 'd1' }),
        'decision not marked seen',
      );
    });
  });

  it('says a batch that failed, and reads the box again — D-14', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(
      new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't'),
    );
    const user = userEvent.setup();
    render(
      <RecommendationBatch
        open={[toDecision(aDecisionPayload('d1')), toDecision(aDecisionPayload('d2'))]}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: t('decisions.batch.action', { count: 2 }) }),
    );
    await user.click(await screen.findByRole('button', { name: t('decisions.batch.confirm') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.offline'));
  });

  it('answers with Enter on an option once complete, and ignores another key — D-18', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(
      aDecisionPayload('d1', {
        status: 'answered',
        answeredBy: 'user',
        answeredFrom: 'web',
      }) as never,
    );
    vi.spyOn(api, 'get').mockImplementation(((path: string) =>
      Promise.resolve(
        path === '/decisions?status=open'
          ? { items: [aDecisionPayload('d1')], open: 1, nextCursor: null }
          : { items: [], open: 1, nextCursor: null },
      )) as never);
    const user = userEvent.setup();
    render(<DecisionsScreen onOpenSession={vi.fn()} />);

    const left = await screen.findByRole('radio', { name: /Left/ });
    left.focus();
    await user.keyboard('{Enter}');
    await user.keyboard('x');
    expect(post).not.toHaveBeenCalled();

    await user.keyboard('1');
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(post).toHaveBeenCalledWith('/decisions/d1/answer', {
        answers: [{ questionId: 'q1', selected: ['a'] }],
      });
    });
  });
});

describe('more of the box', () => {
  it('renders the context of a decision in markdown', async () => {
    vi.spyOn(api, 'get').mockImplementation(((path: string) =>
      Promise.resolve(
        path === '/decisions?status=open'
          ? {
              items: [aDecisionPayload('d1', { context: '## Why\n\nBecause **tests** fail.' })],
              open: 1,
              nextCursor: null,
            }
          : { items: [], open: 1, nextCursor: null },
      )) as never);
    render(<DecisionsScreen onOpenSession={vi.fn()} />);

    expect(await screen.findByRole('heading', { name: 'Why' })).toBeInTheDocument();
  });

  it('says how each decision of a batch ended, a missing one by its id', async () => {
    vi.spyOn(api, 'post').mockResolvedValue({
      outcomes: [
        { id: 'd1', outcome: 'notRecommended', decision: aDecisionPayload('d1') },
        { id: 'd2', outcome: 'notFound', decision: null },
      ],
    } as never);
    const user = userEvent.setup();
    render(
      <RecommendationBatch
        open={[toDecision(aDecisionPayload('d1')), toDecision(aDecisionPayload('d2'))]}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: t('decisions.batch.action', { count: 2 }) }),
    );
    await user.click(await screen.findByRole('button', { name: t('decisions.batch.confirm') }));

    expect(
      await screen.findByText(t('decisions.batchOutcome.notFound', { title: 'd2' })),
    ).toBeInTheDocument();
    expect(
      screen.getByText(t('decisions.batchOutcome.notRecommended', { title: 'Decision d1' })),
    ).toBeInTheDocument();
  });
});

describe('the rest of the edges', () => {
  it('closes the batch with Escape, sending nothing', async () => {
    const post = vi.spyOn(api, 'post');
    const user = userEvent.setup();
    render(
      <RecommendationBatch
        open={[toDecision(aDecisionPayload('d1')), toDecision(aDecisionPayload('d2'))]}
      />,
    );

    await user.click(
      screen.getByRole('button', { name: t('decisions.batch.action', { count: 2 }) }),
    );
    await screen.findByRole('dialog');
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(post).not.toHaveBeenCalled();
  });

  it('reads a link again from its error, and shows a session it cannot open as text', async () => {
    let fail = true;
    vi.spyOn(api, 'get').mockImplementation((() =>
      fail
        ? Promise.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't'))
        : Promise.resolve(
            aDecisionPayload('d1', { evidence: [{ kind: 'session', ref: 'ses-9' }] }),
          )) as never);
    vi.spyOn(api, 'post').mockResolvedValue(undefined as never);
    const user = userEvent.setup();
    render(<DecisionLink decisionId="d1" onOpenSession={vi.fn()} />);

    const retry = await screen.findByRole('button', { name: t('common.action.retry') });
    fail = false;
    await user.click(retry);

    expect(
      await screen.findByText(t('decisions.card.evidenceRef', { kind: 'session', ref: 'ses-9' })),
    ).toBeInTheDocument();
  });
});
