import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import type { LogEntry } from '@remote-claude/contracts';

import { useAuthStore } from '@/features/auth';
import { commandRegistry } from '@/features/commands';
import * as authService from '@/features/auth/services/auth.service';
import { BackendLevelStatusItem, BrowserDebugStatusItem } from '@/features/diagnostics';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { ErrorState } from '@/shared/components/ErrorState';
import { useTraceDestination } from '@/shared/hooks/useTraceDestination';
import { useBrowserLevel } from '@/shared/logging/browser-level';
import { logger } from '@/shared/logging/logger';
import { mountApp } from '../../../support/app';
import {
  aFailure,
  aLevel,
  aPage,
  anEntry,
  logsBackend,
  NOT_OPERATOR,
  operatorCapabilities,
} from '../../../support/logs';
import { render, renderRouted, translator } from '../../../support/render';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};
const RAISED = aLevel({
  current: 'debug',
  configured: 'info',
  elevatedSince: new Date(Date.now() - 5 * 60_000).toISOString(),
  changedBy: 'auth|op',
});

/** A line with some of its fields taken out. */
function without(entry: LogEntry, ...keys: (keyof LogEntry)[]): LogEntry {
  const copy: Record<string, unknown> = { ...entry };
  for (const key of keys) delete copy[key];
  return copy as unknown as LogEntry;
}

async function theList(): Promise<HTMLElement> {
  return screen.findByRole('list', { name: t('diagnostics.logs.listLabel') });
}

describe('the chain of a trace, and the way to it — plan 18, B-20', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    useTraceDestination.setState({ open: null });
  });

  it('opens the chain by layer, with bars, the hanging operation and the errors — S-72', async () => {
    const user = userEvent.setup();
    const chain = [
      anEntry(1, { traceId: 'tr-1', op: 'http.request' }),
      anEntry(2, { traceId: 'tr-1', op: 'db.query', msg: 'select' }),
      anEntry(3, { traceId: 'tr-1', op: 'engine.input', msg: 'to the agent' }),
      anEntry(5, {
        traceId: 'tr-1',
        op: 'http.response',
        level: 'error',
        msg: 'it failed',
        durationMs: 4000,
      }),
      without(anEntry(6, { traceId: 'tr-1', msg: 'no operation' }), 'op'),
    ];
    const app = mountApp('/diagnostics/logs');
    logsBackend({
      page: () => Promise.resolve(aPage([chain[0] as never])),
      trace: (traceId) =>
        Promise.resolve({
          traceId,
          entries: chain,
          pairs: [
            {
              op: 'http.request',
              startCursor: 'e7.1',
              endCursor: 'e7.5',
              durationMs: 4000,
              pending: false,
            },
            { op: 'engine.input', startCursor: 'e7.3', endCursor: null, pending: true },
            { op: 'ws.inbound', startCursor: 'e7.6', endCursor: 'e7.6', pending: false },
          ],
        }),
    });

    await user.click(
      within(await theList()).getByRole('button', {
        name: t('diagnostics.logs.openTrace', { traceId: 'tr-1' }),
      }),
    );
    const drawer = await screen.findByRole('dialog', { name: t('diagnostics.trace.title') });

    for (const layer of ['layerEdge', 'layerDatabase', 'layerEngine']) {
      expect(
        await within(drawer).findByRole('heading', { name: t(`diagnostics.trace.${layer}`) }),
      ).toBeVisible();
    }
    const useCases = within(drawer).getByRole('heading', {
      name: t('diagnostics.trace.layerApplication'),
    });
    expect(useCases.parentElement).toHaveTextContent('no operation');
    expect(within(drawer).getByText(t('diagnostics.trace.pending'))).toBeVisible();
    expect(
      within(drawer).getByText(t('diagnostics.trace.summary', { ms: 5000, errors: 1, pending: 1 })),
    ).toBeVisible();
    expect(within(drawer).getByText('it failed').closest('li')).toHaveClass('border-destructive');
    expect(
      within(within(drawer).getByRole('list', { name: t('diagnostics.trace.bars') })).getAllByRole(
        'listitem',
      ),
    ).toHaveLength(3);
    expect(within(drawer).getByText('no operation')).toBeVisible();

    await user.click(within(drawer).getByRole('button', { name: t('diagnostics.trace.filter') }));
    await waitFor(() => {
      expect(app.search()).toMatchObject({ traceId: 'tr-1' });
    });
    expect(screen.queryByRole('dialog', { name: t('diagnostics.trace.title') })).toBeNull();
  });

  it('closes with Esc, and says when the buffer holds nothing of the trace', async () => {
    const user = userEvent.setup();
    logsBackend({ page: () => Promise.resolve(aPage([anEntry(1, { traceId: 'gone' })])) });
    mountApp('/diagnostics/logs');

    await user.click(
      within(await theList()).getByRole('button', {
        name: t('diagnostics.logs.openTrace', { traceId: 'gone' }),
      }),
    );
    const drawer = await screen.findByRole('dialog', { name: t('diagnostics.trace.title') });
    expect(await within(drawer).findByText(t('diagnostics.trace.empty'))).toBeVisible();

    await user.keyboard('{Escape}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    // From the registry too — the same command the help lists with its key.
    await user.click(
      within(await theList()).getByRole('button', {
        name: t('diagnostics.logs.openTrace', { traceId: 'gone' }),
      }),
    );
    await screen.findByRole('dialog', { name: t('diagnostics.trace.title') });
    act(() => {
      void commandRegistry.command('logs.closeTrace')?.run();
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('says why the chain could not be read', async () => {
    const user = userEvent.setup();
    logsBackend({
      page: () => Promise.resolve(aPage([anEntry(1, { traceId: 'bad' })])),
      trace: () => Promise.reject(aFailure('INTERNAL_ERROR', 'common.error.unexpected')),
    });
    mountApp('/diagnostics/logs');

    await user.click(
      within(await theList()).getByRole('button', {
        name: t('diagnostics.logs.openTrace', { traceId: 'bad' }),
      }),
    );
    const drawer = await screen.findByRole('dialog', { name: t('diagnostics.trace.title') });
    expect(await within(drawer).findByText(t('common.error.unexpected'))).toBeVisible();
  });

  it('gives an error anywhere in the app "see in the logs" for the operator — S-73', async () => {
    const user = userEvent.setup();
    logsBackend({
      other: (path) =>
        path === '/devices'
          ? Promise.reject(new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'tr-77'))
          : undefined,
    });
    const app = mountApp('/devices');

    const alert = await screen.findByRole('alert');
    await user.click(await within(alert).findByRole('button', { name: t('common.trace.seeLogs') }));

    await waitFor(() => {
      expect(app.path()).toBe('/diagnostics/logs');
    });
    expect(app.search()).toMatchObject({ traceId: 'tr-77' });
  });

  it('gives somebody who does not operate only the copy of the trace — S-73', async () => {
    const user = userEvent.setup();
    logsBackend({
      capabilities: () => Promise.resolve(NOT_OPERATOR),
      other: (path) =>
        path === '/devices'
          ? Promise.reject(new AppError('INTERNAL_ERROR', 'common.error.unexpected', 'tr-78'))
          : undefined,
    });
    mountApp('/devices');

    const alert = await screen.findByRole('alert');
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    await user.click(within(alert).getByRole('button', { name: t('common.trace.copy') }));

    expect(write).toHaveBeenCalledWith('tr-78');
    expect(await within(alert).findByText(t('common.trace.copied'))).toBeVisible();
    expect(within(alert).queryByRole('button', { name: t('common.trace.seeLogs') })).toBeNull();
  });

  it('says when the clipboard refused the trace', async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, 'writeText').mockRejectedValue(new Error('denied'));
    render(<ErrorState error={new AppError('X', 'common.error.unexpected', 'tr-9')} />);

    await user.click(screen.getByRole('button', { name: t('common.trace.copy') }));

    expect(await screen.findByText(t('common.trace.copyFailed'))).toBeVisible();
  });
});

describe('the levels — plan 18, B-21', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
    vi.spyOn(console, 'debug').mockImplementation(() => undefined);
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
  });

  afterEach(() => {
    act(() => {
      useBrowserLevel.getState().disable();
    });
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('raises the backend choosing only a level, says since when and by whom, and puts it back — S-74', async () => {
    const user = userEvent.setup();
    let capabilities = operatorCapabilities();
    logsBackend({ capabilities: () => Promise.resolve(capabilities) });
    const put = vi.spyOn(api, 'put').mockImplementation(() => {
      capabilities = operatorCapabilities({ logLevel: RAISED });
      return Promise.resolve(RAISED);
    });
    const del = vi.spyOn(api, 'delete').mockImplementation(() => {
      capabilities = operatorCapabilities();
      return Promise.resolve(aLevel());
    });
    mountApp('/diagnostics/logs');

    await user.click(await screen.findByRole('button', { name: t('diagnostics.logs.levels') }));
    const section = await screen.findByRole('region', { name: t('diagnostics.logs.backendLevel') });
    expect(within(section).getByText(t('diagnostics.logs.levelNoDeadline'))).toBeVisible();
    await user.selectOptions(
      within(section).getByRole('combobox', { name: t('diagnostics.logs.pickLevel') }),
      'debug',
    );
    await user.click(within(section).getByRole('button', { name: t('diagnostics.logs.setLevel') }));

    expect(put).toHaveBeenCalledWith('/diagnostics/log-level', { level: 'debug' });
    expect(await within(section).findByText(/by auth\|op/)).toBeVisible();
    expect(
      within(section).getByText(
        t('diagnostics.logs.levelNow', { current: 'debug', configured: 'info' }),
      ),
    ).toBeVisible();

    await user.click(
      within(section).getByRole('button', {
        name: t('diagnostics.logs.revertLevel', { level: 'info' }),
      }),
    );
    expect(del).toHaveBeenCalledWith('/diagnostics/log-level');
    await waitFor(() => {
      expect(within(section).queryByText(/by auth\|op/)).toBeNull();
    });
  });

  it('offers trace when the backend already logs at debug', async () => {
    const user = userEvent.setup();
    logsBackend({
      capabilities: () => Promise.resolve(operatorCapabilities({ logLevel: RAISED })),
    });
    mountApp('/diagnostics/logs');

    await user.click(await screen.findByRole('button', { name: t('diagnostics.logs.levels') }));
    const section = await screen.findByRole('region', { name: t('diagnostics.logs.backendLevel') });

    expect(
      within(section).getByRole('combobox', { name: t('diagnostics.logs.pickLevel') }),
    ).toHaveValue('trace');
  });

  it('says why a change of level was refused', async () => {
    const user = userEvent.setup();
    logsBackend();
    vi.spyOn(api, 'put').mockRejectedValue(
      aFailure('SERVICE_UNAVAILABLE', 'diagnostics.error.trailUnavailable'),
    );
    mountApp('/diagnostics/logs');

    await user.click(await screen.findByRole('button', { name: t('diagnostics.logs.levels') }));
    const section = await screen.findByRole('region', { name: t('diagnostics.logs.backendLevel') });
    await user.click(within(section).getByRole('button', { name: t('diagnostics.logs.setLevel') }));

    expect(await within(section).findByText(t('diagnostics.error.trailUnavailable'))).toBeVisible();
  });

  it('shows the operator a raised backend in the status bar, and "back" puts it back — S-134', async () => {
    const user = userEvent.setup();
    let capabilities = operatorCapabilities({ logLevel: RAISED });
    vi.spyOn(api, 'get').mockImplementation(() => Promise.resolve(capabilities));
    vi.spyOn(api, 'delete').mockImplementation(() => {
      capabilities = operatorCapabilities();
      return Promise.resolve(aLevel());
    });
    const routed = renderRouted(<BackendLevelStatusItem />);

    const item = await screen.findByRole('button', {
      name: t('diagnostics.status.backendLevel', { level: 'debug' }),
    });
    await user.click(item);
    await user.click(
      await screen.findByRole('menuitem', {
        name: t('diagnostics.logs.revertLevel', { level: 'info' }),
      }),
    );

    await waitFor(() => {
      expect(
        screen.queryByRole('button', { name: /above what it was configured with/ }),
      ).toBeNull();
    });
    capabilities = operatorCapabilities({ logLevel: RAISED });
    routed.unmount();

    renderRouted(<BackendLevelStatusItem />);
    await user.click(
      await screen.findByRole('button', { name: /above what it was configured with/ }),
    );
    await user.click(
      await screen.findByRole('menuitem', { name: t('diagnostics.status.openLogs') }),
    );
  });

  it('never shows the indicator to somebody who does not operate — S-134', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ ...NOT_OPERATOR, logLevel: RAISED });
    const get = vi.mocked(api.get);
    render(<BackendLevelStatusItem />);

    await waitFor(() => {
      expect(get).toHaveBeenCalled();
    });
    expect(screen.queryByRole('button')).toBeNull();
  });

  it('marks "Logs and diagnostics" on any screen while the backend is raised — S-134', async () => {
    logsBackend({
      capabilities: () => Promise.resolve(operatorCapabilities({ logLevel: RAISED })),
    });
    mountApp('/about');

    const entry = await screen.findByRole('link', { name: t('navigation.entry.diagnostics') });
    expect(
      await within(entry).findByRole('img', { name: t('diagnostics.status.badgeBackend') }),
    ).toBeInTheDocument();
  });

  it('switches debug on in this browser, shows it in the status bar, and it goes off by itself — S-75', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const user = userEvent.setup({ advanceTimers: (ms) => vi.advanceTimersByTime(ms) });
    logsBackend({ capabilities: () => Promise.resolve(NOT_OPERATOR) });
    mountApp('/diagnostics/logs');

    await user.click(
      await screen.findByRole('button', { name: t('diagnostics.logs.browserDebugOn') }),
    );
    expect(logger.level).toBe('debug');
    expect(await screen.findByText(/^This browser logs at debug until/)).toBeVisible();
    const entry = screen.getByRole('link', { name: t('navigation.entry.diagnostics') });
    expect(
      within(entry).getByRole('img', { name: t('diagnostics.status.badgeBrowser') }),
    ).toBeInTheDocument();

    render(<BrowserDebugStatusItem />);
    expect(
      screen.getByRole('button', { name: /^Debug in this browser until .* — switch it off$/ }),
    ).toBeVisible();

    act(() => {
      vi.advanceTimersByTime(30 * 60_000);
    });
    expect(logger.level).toBe('silent');
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /switch it off$/ })).toBeNull();
    });
    expect(
      screen.getByRole('button', { name: t('diagnostics.logs.browserDebugOn') }),
    ).toBeVisible();
  });

  it('switches debug in this browser off from the status bar in one press', async () => {
    const user = userEvent.setup();
    act(() => {
      useBrowserLevel.getState().enable();
    });
    render(<BrowserDebugStatusItem />);

    await user.click(screen.getByRole('button', { name: /switch it off$/ }));

    expect(useBrowserLevel.getState().until).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
  });
});
