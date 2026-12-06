import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { BudgetFacts } from '@/features/audit';
import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { mountApp } from '../../../support/app';
import { anEmptyTrail } from '../../../support/audit-trail';
import { render, translator } from '../../../support/render';

const t = translator('en');
const pt = translator('pt-BR');

function aFact(id: string, kind: string, details: Record<string, unknown>) {
  return {
    id,
    kind,
    subjectId: 'bud_1',
    subjectLabel: 'day',
    details: {
      scope: 'user',
      folder: null,
      period: 'day',
      unit: 'usd',
      limitBefore: null,
      mode: 'notify',
      push: false,
      ...details,
    },
    at: '2026-09-26T12:00:00.000Z',
  };
}

const CREATED = aFact('e1', 'usage.budgetCreated', { limit: '10000000000' });
const RAISED = aFact('e2', 'usage.budgetUpdated', {
  limitBefore: '10000000000',
  limit: '25000000000',
  mode: 'block',
});
const DELETED = aFact('e3', 'usage.budgetDeleted', {
  scope: 'folder',
  folder: '/srv/app',
  period: 'month',
  unit: 'tokens',
  limitBefore: '500000',
  limit: '500000',
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the changes to the usage budgets on /audit — plan 16, D-13, S-123', () => {
  it('shows creating and raising a budget, with the limit before and after, translated', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ events: [RAISED, CREATED, DELETED], nextCursor: null });

    const { container } = render(<BudgetFacts />);

    const list = await screen.findByRole('list', { name: t('audit.budgets.title') });
    const [raised, created, deleted] = within(list).getAllByRole('listitem');
    expect(raised).toHaveTextContent(t('audit.budgetAct.updated'));
    expect(raised).toHaveTextContent('Daily budget');
    expect(raised).toHaveTextContent(
      t('audit.budgets.limitChange', { before: '$10.00', after: '$25.00' }),
    );
    expect(raised).toHaveTextContent(t('audit.budgets.modeBlock'));
    expect(created).toHaveTextContent(t('audit.budgetAct.created'));
    expect(created).toHaveTextContent(t('audit.budgets.limit', { limit: '$10.00' }));
    expect(created).toHaveTextContent(t('audit.budgets.modeNotify'));
    expect(created).toHaveAccessibleName(/^Budget created: Daily budget, /);
    expect(deleted).toHaveTextContent('Monthly budget for /srv/app');
    expect(deleted).toHaveTextContent(t('audit.budgets.limit', { limit: '500,000 tokens' }));
    expect(get).toHaveBeenCalledWith('/audit-events?kind=usage.budget');
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says a change with no limit kept without one, in Portuguese too', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({
      events: [{ ...CREATED, details: null }],
      nextCursor: null,
    });

    render(<BudgetFacts />, 'pt-BR');

    const list = await screen.findByRole('list', { name: pt('audit.budgets.title') });
    const [row] = within(list).getAllByRole('listitem');
    expect(row).toHaveTextContent(pt('audit.budgetAct.created'));
    expect(row).not.toHaveTextContent('Limite');
  });

  it('says nothing was changed yet, and pages the rest', async () => {
    const user = userEvent.setup();
    vi.spyOn(api, 'get')
      .mockResolvedValueOnce({ events: [], nextCursor: null })
      .mockResolvedValueOnce({ events: [CREATED], nextCursor: 'c2' })
      .mockResolvedValueOnce({ events: [RAISED], nextCursor: null });

    const empty = render(<BudgetFacts />);
    expect(await screen.findByText(t('audit.budgets.emptyTitle'))).toBeVisible();
    empty.unmount();

    render(<BudgetFacts />);
    await user.click(await screen.findByRole('button', { name: t('audit.budgets.loadMore') }));
    expect(await screen.findByText(t('audit.budgetAct.updated'))).toBeVisible();
  });

  it('is a section of /audit, beside the trail', async () => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue({
      accessToken: 'a',
      userId: 'auth|42',
      expiresAt: Date.now() + 900_000,
      idToken: null,
    });
    vi.spyOn(api, 'get').mockImplementation((path: string) => {
      if (path.startsWith('/audit-events?kind=usage.budget')) {
        return Promise.resolve({ events: [CREATED, RAISED], nextCursor: null });
      }
      return Promise.resolve(
        path.startsWith('/audit-events')
          ? { events: [], nextCursor: null }
          : (anEmptyTrail(path) ?? { entries: [], nextCursor: null }),
      );
    });

    mountApp('/audit');

    const list = await screen.findByRole('list', { name: t('audit.budgets.title') });
    expect(within(list).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.getByText(t('audit.list.emptyTitle'))).toBeVisible();
  });
});
