import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { mountApp } from '../../../support/app';
import { aLiveSocket } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { aPage, anEntry, logFollower, logsBackend } from '../../../support/logs';
import { translator } from '../../../support/render';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

async function theList(): Promise<HTMLElement> {
  return screen.findByRole('list', { name: t('diagnostics.logs.listLabel') });
}

/** The messages of the lines on screen, in order. */
function messages(list: HTMLElement): string[] {
  return within(list)
    .getAllByRole('listitem')
    .map((item) => item.textContent ?? '')
    .filter((text) => /line \d+/.test(text))
    .map((text) => /line \d+/.exec(text)?.[0] ?? '');
}

function pageIs(state: 'visible' | 'hidden'): void {
  Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => state });
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

/** Entries `from`…`to`, as the follow sends them. */
function lines(from: number, to: number) {
  return Array.from({ length: to - from + 1 }, (_, at) => anEntry(from + at));
}

describe('following the log live — plan 18, B-19', () => {
  let socket: LiveSocket;
  let follow: ReturnType<typeof logFollower>;

  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    socket = aLiveSocket();
    socket.connect();
    follow = logFollower(socket);
  });

  afterEach(() => {
    socket.close();
    pageIs('visible');
    vi.restoreAllMocks();
  });

  async function startFollowing(user: ReturnType<typeof userEvent.setup>): Promise<HTMLElement> {
    const list = await theList();
    await user.click(screen.getByRole('button', { name: t('diagnostics.logs.follow') }));
    await waitFor(() => {
      expect(follow.asked()).toBeDefined();
    });
    follow.following();
    expect(await screen.findByText(t('diagnostics.logs.tailLive'))).toBeVisible();
    return list;
  }

  it('follows from the page’s last cursor with the view’s filter; new lines come in at the end — S-66', async () => {
    const user = userEvent.setup();
    logsBackend({
      page: () => Promise.resolve(aPage([anEntry(1), anEntry(2)], { lastCursor: 'e7.2' })),
    });
    mountApp('/diagnostics/logs?level=warn');

    const list = await startFollowing(user);
    expect(follow.asked()?.['payload']).toEqual({ filter: { level: 'warn' }, afterCursor: 'e7.2' });

    follow.appended('l1', 1, lines(3, 4));

    await waitFor(() => {
      expect(messages(list)).toEqual(['line 1', 'line 2', 'line 3', 'line 4']);
    });
  });

  it('pauses when scrolled up, says how many new lines arrived, and takes back to the end — S-66', async () => {
    const user = userEvent.setup();
    logsBackend();
    mountApp('/diagnostics/logs');

    const list = await startFollowing(user);
    const scroller = list.parentElement as HTMLElement;
    Object.defineProperty(scroller, 'scrollHeight', { configurable: true, get: () => 2000 });
    Object.defineProperty(scroller, 'clientHeight', { configurable: true, get: () => 300 });
    scroller.scrollTop = 100;
    fireEvent.scroll(scroller);

    follow.appended('l1', 1, lines(3, 5));

    const pill = await screen.findByRole('button', {
      name: t('diagnostics.logs.newLines', { count: 3 }),
    });
    expect(scroller.scrollTop).toBe(100);

    await user.click(pill);
    expect(scroller.scrollTop).toBe(2000);
    expect(screen.queryByRole('button', { name: /New lines/ })).toBeNull();
  });

  it('lets go when the tab is hidden, and follows again from the last cursor on return — S-67', async () => {
    const user = userEvent.setup();
    logsBackend();
    mountApp('/diagnostics/logs');

    await startFollowing(user);
    follow.appended('l1', 1, lines(3, 7));
    await screen.findByText('line 7');

    pageIs('hidden');
    await waitFor(() => {
      expect(follow.unfollows().at(-1)?.['payload']).toEqual({ followId: 'l1' });
    });

    pageIs('visible');
    await waitFor(() => {
      expect(follow.follows()).toHaveLength(2);
    });
    expect(follow.asked()?.['payload']).toEqual({ filter: {}, afterCursor: 'e7.7' });
  });

  it('keeps at most its ceiling; the oldest leave with a notice, and the page still answers — S-68', async () => {
    const user = userEvent.setup();
    logsBackend();
    mountApp('/diagnostics/logs');

    const list = await startFollowing(user);
    for (let lot = 0; lot < 41; lot += 1) {
      const first = 3 + lot * 500;
      follow.appended('l1', lot + 1, lines(first, first + 499));
    }

    expect(await screen.findByText(t('diagnostics.logs.trimmed', { count: 502 }))).toBeVisible();
    expect(within(list).getAllByRole('listitem')[0]).toHaveAttribute('aria-setsize', '20000');
    expect(screen.getByRole('button', { name: t('diagnostics.logs.older') })).toBeEnabled();
  }, 30_000);

  it('draws a divider, with time and count, for a gap and for a restart — S-69', async () => {
    const user = userEvent.setup();
    logsBackend();
    mountApp('/diagnostics/logs');

    const list = await startFollowing(user);
    follow.appended('l1', 1, lines(3, 3), { gap: 12 });
    follow.reset('l1', 2, 'restarted');
    follow.appended('l1', 3, [anEntry(1, { cursor: 'f2.1', msg: 'after restart' })]);

    expect(
      await within(list).findByText(/lines that left the buffer before they could be sent: 12$/),
    ).toBeVisible();
    expect(within(list).getByText(/the backend started again/)).toBeVisible();
    expect(within(list).getByText('after restart')).toBeVisible();
    expect(screen.getByText(t('diagnostics.logs.tailLive'))).toBeVisible();

    follow.reset('l1', 4, 'disabled');
    expect(await within(list).findByText(/the buffer was switched off/)).toBeVisible();
    expect(await screen.findByText(t('diagnostics.logs.tailEnded'))).toBeVisible();
  });

  it('says a ceiling in the bar and waits for "try again"; a dropped socket comes back by itself — S-70', async () => {
    const user = userEvent.setup();
    logsBackend();
    mountApp('/diagnostics/logs');

    await theList();
    await user.click(screen.getByRole('button', { name: t('diagnostics.logs.follow') }));
    await waitFor(() => {
      expect(follow.asked()).toBeDefined();
    });
    follow.refused('DIAG_LOG_FOLLOW_LIMIT', 'diagnostics.error.followLimit', {
      limit: 2,
      scope: 'connection',
    });

    const bar = await screen.findByText(t('diagnostics.error.followLimit', { limit: 2 }));
    expect(bar).toBeVisible();
    expect(follow.follows()).toHaveLength(1);

    await user.click(within(bar).getByRole('button', { name: t('common.action.retry') }));
    await waitFor(() => {
      expect(follow.follows()).toHaveLength(2);
    });
    follow.following('l2');
    await screen.findByText(t('diagnostics.logs.tailLive'));

    act(() => {
      socket.drop();
    });
    expect(await screen.findByText(t('diagnostics.logs.tailInterrupted'))).toBeVisible();
  });

  it('switched off and on twice, never draws a line twice — S-71', async () => {
    const user = userEvent.setup();
    logsBackend();
    mountApp('/diagnostics/logs');

    const list = await startFollowing(user);
    follow.appended('l1', 1, lines(3, 4));
    await within(list).findByText('line 4');
    const followButton = screen.getByRole('button', { name: t('diagnostics.logs.follow') });

    for (const [id, after] of [
      ['l2', 'e7.4'],
      ['l3', 'e7.5'],
    ] as const) {
      await user.click(followButton);
      await user.click(followButton);
      await waitFor(() => {
        expect(follow.follows().at(-1)?.['payload']).toEqual({ filter: {}, afterCursor: after });
      });
      follow.following(id);
      follow.appended(id, 1, lines(4, 5));
    }

    await within(list).findByText('line 5');
    expect(messages(list)).toEqual(['line 1', 'line 2', 'line 3', 'line 4', 'line 5']);
    expect(follow.unfollows().length).toBeGreaterThanOrEqual(2);
  });
});
