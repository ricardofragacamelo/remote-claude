import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { api } from '@/shared/api/api';
import { useBrowserLevel } from '@/shared/logging/browser-level';
import { mountApp } from '../../../support/app';
import { aFailure, aPage, anEntry, logsBackend } from '../../../support/logs';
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

/** Runs a command of the palette by what it is called. */
async function fromPalette(user: ReturnType<typeof userEvent.setup>, label: string): Promise<void> {
  await user.keyboard('{Control>}{Shift>}p{/Shift}{/Control}');
  const palette = await screen.findByRole('dialog', { name: t('palette.dialog.title') });
  await user.type(within(palette).getByRole('combobox'), `${label}{Enter}`);
  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: t('palette.dialog.title') })).toBeNull();
  });
}

/** The names of the files the page handed to the browser's download. */
function downloads(): string[] {
  const names: string[] = [];
  vi.stubGlobal(
    'URL',
    Object.assign(URL, { createObjectURL: () => 'blob:x', revokeObjectURL: () => undefined }),
  );
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    names.push(this.download);
  });
  return names;
}

describe('export, copy, the menu of a line and the palette — plan 18, B-22', () => {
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
    vi.unstubAllGlobals();
  });

  it('copies a line, its JSON, filters by its trace, module and operation, leaves its module out, opens its chain — S-77', async () => {
    const user = userEvent.setup();
    logsBackend({
      page: () =>
        Promise.resolve(
          aPage([
            anEntry(1, { traceId: 'tr-1', module: 'health', op: 'db.query', msg: 'menu me' }),
          ]),
        ),
    });
    const app = mountApp('/diagnostics/logs');
    const write = vi.spyOn(navigator.clipboard, 'writeText');
    await theList();

    // A new filter is a new view: the line is drawn again, and found again.
    const choose = async (label: string): Promise<void> => {
      const row = await within(await theList()).findByRole('button', { name: /menu me/ });
      await user.pointer({ keys: '[MouseRight]', target: row });
      const menu = await screen.findByRole('menu', { name: t('diagnostics.logs.lineMenu') });
      await user.click(within(menu).getByRole('menuitem', { name: label }));
    };

    await choose(t('diagnostics.logsMenu.copyLine'));
    await choose(t('diagnostics.logsMenu.copyJson'));
    expect(write.mock.calls[0]?.[0]).toContain('"msg":"menu me"');
    expect(write.mock.calls[1]?.[0]).toContain('\n  "msg": "menu me"');

    await choose(t('diagnostics.logsMenu.filterModule'));
    await waitFor(() => {
      expect(app.search()).toMatchObject({ module: 'health' });
    });
    await choose(t('diagnostics.logsMenu.filterOp'));
    await waitFor(() => {
      expect(app.search()).toMatchObject({ op: 'db.query' });
    });
    await choose(t('diagnostics.logsMenu.filterTrace'));
    await waitFor(() => {
      expect(app.search()).toMatchObject({ traceId: 'tr-1' });
    });
    await choose(t('diagnostics.logsMenu.excludeModule'));
    await waitFor(() => {
      expect(app.search()).toMatchObject({ q: '!health' });
    });

    await choose(t('diagnostics.logsMenu.openTrace'));
    expect(await screen.findByRole('dialog', { name: t('diagnostics.trace.title') })).toBeVisible();
  });

  it('exports the view with its filters, named with its period — S-79', async () => {
    const user = userEvent.setup();
    logsBackend();
    const names = downloads();
    const bytes = vi.spyOn(api, 'bytes').mockResolvedValue({
      status: 200,
      blob: new Blob(['{}\n']),
      header: () =>
        'attachment; filename="backend-log-20261128T1000Z-20261128T1100Z.ndjson"; filename*=UTF-8\'\'backend-log-20261128T1000Z-20261128T1100Z.ndjson',
    });
    mountApp('/diagnostics/logs?level=warn&from=2026-11-28T10:00:00Z&to=2026-11-28T11:00:00Z');

    await theList();
    await user.click(screen.getByRole('button', { name: t('diagnostics.logs.export') }));

    await waitFor(() => {
      expect(names).toEqual(['backend-log-20261128T1000Z-20261128T1100Z.ndjson']);
    });
    expect(bytes.mock.calls[0]?.[0]).toBe(
      '/diagnostics/logs/export?level=warn&from=2026-11-28T10%3A00%3A00.000Z&to=2026-11-28T11%3A00%3A00.000Z',
    );
    expect(
      await screen.findByText(
        t('diagnostics.logs.exported', {
          name: 'backend-log-20261128T1000Z-20261128T1100Z.ndjson',
        }),
      ),
    ).toBeVisible();
  });

  it('says why an export was refused, and saves nothing', async () => {
    const user = userEvent.setup();
    logsBackend();
    const names = downloads();
    vi.spyOn(api, 'bytes').mockRejectedValue(
      aFailure('SERVICE_UNAVAILABLE', 'diagnostics.error.trailUnavailable'),
    );
    mountApp('/diagnostics/logs');

    await theList();
    await user.click(screen.getByRole('button', { name: t('diagnostics.logs.export') }));

    expect(await screen.findByText(t('diagnostics.error.trailUnavailable'))).toBeVisible();
    expect(names).toEqual([]);
  });

  it('copies the lines of the view as JSON lines', async () => {
    const user = userEvent.setup();
    logsBackend();
    mountApp('/diagnostics/logs');
    const write = vi.spyOn(navigator.clipboard, 'writeText');

    await theList();
    await user.click(screen.getByRole('button', { name: t('diagnostics.logs.copyVisible') }));

    const lines = (write.mock.calls[0]?.[0] ?? '')
      .split('\n')
      .map((line) => JSON.parse(line) as { msg: string });
    expect(lines.map((line) => line.msg)).toEqual(['line 1', 'line 2']);
  });

  it('runs from the palette what the buttons do — S-78', async () => {
    const user = userEvent.setup();
    logsBackend();
    const names = downloads();
    vi.spyOn(api, 'bytes').mockResolvedValue({
      status: 200,
      blob: new Blob(['']),
      header: () => null,
    });
    const app = mountApp('/diagnostics/logs?level=warn');

    await theList();
    await fromPalette(user, t('diagnostics.logsCommand.follow'));
    expect(screen.getByRole('button', { name: t('diagnostics.logs.follow') })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    await fromPalette(user, t('diagnostics.logsCommand.export'));
    await waitFor(() => {
      expect(names).toEqual(['backend-log.ndjson']);
    });

    await fromPalette(user, t('diagnostics.logsCommand.setBackendLevel'));
    const section = await screen.findByRole('region', { name: t('diagnostics.logs.backendLevel') });
    await waitFor(() => {
      expect(
        within(section).getByRole('combobox', { name: t('diagnostics.logs.pickLevel') }),
      ).toHaveFocus();
    });

    await fromPalette(user, t('diagnostics.logsCommand.browserDebug'));
    expect(useBrowserLevel.getState().until).not.toBeNull();

    await fromPalette(user, t('diagnostics.logsCommand.clearFilters'));
    await waitFor(() => {
      expect(app.search()).toEqual({});
    });
  });
});
