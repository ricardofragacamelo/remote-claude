import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { mountApp } from '../../../support/app';
import { translator } from '../../../support/render';
import { aViewport } from '../../../support/viewport';
import { anEngineDto, anEngineList, FEWER_CAPABILITIES } from '../../../support/engines';
import { aDetail, aTurn, aUsageError, usageBackend } from '../../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

describe('the detail of a session or a conversation — plan 16, B-19', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('opens by its own link beside the screen, with its facts and its turns', async () => {
    const get = usageBackend();
    const { container } = mountApp('/usage/sessions/sess_1?tab=sessions');

    const panel = await screen.findByRole('complementary', { name: t('usage.detail.label') });
    expect(await within(panel).findByRole('heading', { name: 'Fix the login' })).toBeVisible();
    expect(get).toHaveBeenCalledWith('/usage/sessions/sess_1');
    expect(within(panel).getByText('/home/u/projects/alpha')).toBeVisible();
    expect(within(panel).getByText(t('usage.detail.ownerYou'))).toBeVisible();
    expect(within(panel).getByText('82%')).toBeVisible();
    expect(
      within(panel).getByRole('img', {
        name: t('usage.detail.sparkline', { total: '$0.42', turns: 2 }),
      }),
    ).toBeVisible();
    expect(await axe(container)).toHaveNoViolations();
  });

  it('says the basis of each turn in a sentence — S-78', async () => {
    usageBackend({
      detail: () =>
        Promise.resolve(
          aDetail({
            turns: [
              aTurn({ turnId: 't1', costBasis: 'exact' }),
              aTurn({ turnId: 't2', costBasis: 'reset', outcome: 'cancelled' }),
              aTurn({ turnId: 't3', costBasis: 'zeroed', costUsd: '0.000000', outcome: 'failed' }),
              aTurn({
                turnId: 't4',
                costBasis: 'baselineUnknown',
                costUsd: null,
                outcome: 'limitReached',
              }),
            ],
          }),
        ),
    });
    mountApp('/usage/sessions/sess_1');

    const turns = await screen.findByRole('list', { name: t('usage.detail.turns') });
    const items = within(turns)
      .getAllByRole('listitem')
      .filter((item) => item.parentElement === turns);
    expect(items).toHaveLength(4);
    expect(items[0]).toHaveTextContent(t('usage.basis.exact'));
    expect(items[1]).toHaveTextContent(t('usage.basis.reset'));
    expect(items[1]).toHaveTextContent(t('usage.outcome.cancelled'));
    expect(items[2]).toHaveTextContent(t('usage.basis.zeroed'));
    expect(items[2]).toHaveTextContent('$0.00');
    expect(items[3]).toHaveTextContent(t('usage.basis.baselineUnknown'));
    expect(items[3]).toHaveTextContent(t('usage.outcome.limitReached'));
    expect(items[0]).toHaveTextContent(
      t('usage.detail.modelTokens', {
        input: '100',
        output: '50',
        cacheRead: '900',
        cacheWrite: '10',
      }),
    );
    expect(items[0]).toHaveTextContent(
      t('usage.detail.turnFacts', { duration: '12.3 sec', outcome: t('usage.outcome.completed') }),
    );
  });

  it('pages the older turns by the cursor', async () => {
    const detail = vi.fn((path: string) =>
      Promise.resolve(
        path.includes('cursor=next')
          ? aDetail({ turns: [aTurn({ turnId: 'old', outcome: 'budgetExceeded' })] })
          : aDetail({ nextCursor: 'next' }),
      ),
    );
    usageBackend({ detail });
    mountApp('/usage/sessions/sess_1');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: t('usage.detail.more') }));

    expect(
      await screen.findByText(
        t('usage.detail.turnFacts', {
          duration: '12.3 sec',
          outcome: t('usage.outcome.budgetExceeded'),
        }),
      ),
    ).toBeVisible();
    expect(detail).toHaveBeenCalledWith('/usage/sessions/sess_1?cursor=next');
  });

  it("refuses somebody else's session with a translated error, and leads back — S-87", async () => {
    usageBackend({
      detail: () => Promise.reject(aUsageError('FORBIDDEN', 'usage.error.forbidden')),
    });
    const mounted = mountApp('/usage/sessions/sess_9?tab=sessions');
    const user = userEvent.setup();

    expect(await screen.findByText(t('usage.error.forbidden'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('usage.detail.back') }));

    await waitFor(() => {
      expect(mounted.path()).toBe('/usage');
    });
    expect(mounted.search()).toMatchObject({ tab: 'sessions' });
  });

  it('names a conversation with no title by a short id, and closes by its button', async () => {
    const get = usageBackend({
      detail: () =>
        Promise.resolve(
          aDetail({ kind: 'conversation', sessionId: null, title: null, turns: [aTurn()] }),
        ),
    });
    const mounted = mountApp('/usage/conversations/claude/conv_0123456789');
    const user = userEvent.setup();

    expect(
      await screen.findByRole('heading', { name: t('usage.detail.untitled', { id: 'conv_012' }) }),
    ).toBeVisible();
    expect(get).toHaveBeenCalledWith('/usage/conversations/claude/conv_0123456789');
    // One turn draws no line: there is nothing to grow yet.
    expect(screen.queryByRole('img', { name: /Running total/ })).toBeNull();

    await user.click(screen.getByRole('button', { name: t('usage.detail.close') }));
    await waitFor(() => {
      expect(mounted.path()).toBe('/usage');
    });
  });

  it('opens as a sheet on a phone', async () => {
    aViewport('phone');
    usageBackend();
    mountApp('/usage/sessions/sess_1');

    const sheet = await screen.findByRole('dialog', { name: t('usage.detail.label') });
    expect(await within(sheet).findByRole('heading', { name: 'Fix the login' })).toBeVisible();
  });

  it('holds the shape of the detail while it loads', async () => {
    usageBackend({ detail: () => new Promise(() => undefined) });
    mountApp('/usage/sessions/sess_1');

    expect(await screen.findByRole('status', { name: t('usage.detail.loading') })).toBeVisible();
    expect(screen.getByRole('heading', { name: t('usage.detail.title') })).toBeVisible();
  });

  it('says "none" for what it does not know, and draws the tokens of an agent with no cost', async () => {
    usageBackend({
      engines: () =>
        Promise.resolve(
          anEngineList({ engines: [anEngineDto({ capabilities: FEWER_CAPABILITIES })] }),
        ),
      detail: () =>
        Promise.resolve(
          aDetail({
            folders: [],
            models: [],
            cacheHitPercent: null,
            turns: [
              aTurn({
                turnId: 't1',
                models: [
                  { model: 'model-a', tokens: { inputTokens: 5 }, costUsd: null, priceBasis: null },
                ],
              }),
              aTurn({ turnId: 't2' }),
            ],
          }),
        ),
    });
    mountApp('/usage/sessions/sess_1');

    const panel = await screen.findByRole('complementary', { name: t('usage.detail.label') });
    expect(await within(panel).findAllByText(t('usage.table.none'))).toHaveLength(3);
    expect(
      within(panel).getByRole('img', {
        name: t('usage.detail.sparkline', { total: '1,065', turns: 2 }),
      }),
    ).toBeVisible();
    expect(panel).toHaveTextContent(
      t('usage.detail.modelTokens', { input: '5', output: '0', cacheRead: '0', cacheWrite: '0' }),
    );
  });
});
