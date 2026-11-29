import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { Wallet } from 'lucide-react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { commandRegistry, executeCommand } from '@/features/commands';
import { usageTabs } from '@/features/usage';
import { api } from '@/shared/api/api';
import { wsClient } from '@/shared/api/ws';
import * as download from '@/shared/lib/download';
import { mountApp } from '../../../support/app';
import { translator } from '../../../support/render';
import {
  aSummary,
  aUsageError,
  callsTo,
  totalsOf,
  usageBackend,
  ZONE,
} from '../../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** A file the export answers with, named by the backend. */
function exported(name = 'usage-2026-09.csv'): Awaited<ReturnType<typeof api.bytes>> {
  return {
    status: 200,
    blob: new Blob(['a,b\n']),
    header: (header: string) =>
      header === 'content-disposition' ? `attachment; filename="${name}"` : null,
  };
}

describe('the rest of the usage screen — plan 16, F2', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('the export — B-20', () => {
    it('exports the filters on screen, by turn, saved under the name the backend gave — S-79', async () => {
      usageBackend();
      const bytes = vi.spyOn(api, 'bytes').mockResolvedValue(exported());
      const save = vi.spyOn(download, 'saveFile').mockImplementation(() => undefined);
      mountApp('/usage?preset=7d&folder=%2Fsrv%2Fx');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: t('usage.export.action') }));
      await user.click(await screen.findByRole('menuitem', { name: t('usage.export.byTurn') }));

      expect(await screen.findByRole('status', { name: '' })).toBeDefined();
      expect(
        await screen.findByText(t('usage.export.saved', { name: 'usage-2026-09.csv' })),
      ).toBeVisible();
      const [path] = bytes.mock.calls[0] ?? [''];
      const asked = new URLSearchParams(path.split('?')[1]);
      expect(path.startsWith('/usage/export.csv?')).toBe(true);
      expect(asked.get('level')).toBe('turn');
      expect(asked.get('folder')).toBe('/srv/x');
      expect(asked.get('tz')).toBe(ZONE);
      expect(save).toHaveBeenCalledWith(expect.any(Blob), 'usage-2026-09.csv');

      await user.click(screen.getByRole('button', { name: t('usage.export.dismiss') }));
      expect(screen.queryByText(t('usage.export.saved', { name: 'usage-2026-09.csv' }))).toBeNull();
    });

    it('turns a refusal for size into the way out: exporting by day — S-79', async () => {
      usageBackend();
      const bytes = vi
        .spyOn(api, 'bytes')
        .mockRejectedValueOnce(
          aUsageError('USAGE_EXPORT_TOO_LARGE', 'usage.error.exportTooLarge', { limit: 100000 }),
        )
        .mockResolvedValue(exported('usage-by-day.csv'));
      vi.spyOn(download, 'saveFile').mockImplementation(() => undefined);
      mountApp('/usage');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: t('usage.export.action') }));
      await user.click(await screen.findByRole('menuitem', { name: t('usage.export.byTurn') }));

      const refusal = await screen.findByText(t('usage.error.exportTooLarge', { limit: 100000 }));
      const alert = refusal.closest('[role="alert"]') as HTMLElement;
      await user.click(within(alert).getByRole('button', { name: t('usage.export.byDay') }));

      expect(
        await screen.findByText(t('usage.export.saved', { name: 'usage-by-day.csv' })),
      ).toBeVisible();
      expect(bytes.mock.calls[1]?.[0]).toContain('level=day');
    });

    it('runs from the palette, and says it is running without holding the screen — S-85', async () => {
      usageBackend();
      let finish: (value: Awaited<ReturnType<typeof api.bytes>>) => void = () => undefined;
      vi.spyOn(api, 'bytes').mockImplementation(
        () =>
          new Promise((resolve) => {
            finish = resolve;
          }),
      );
      vi.spyOn(download, 'saveFile').mockImplementation(() => undefined);
      mountApp('/usage');
      await screen.findByRole('button', { name: t('usage.export.action') });

      await waitFor(() => {
        expect(commandRegistry.command('usage.export')).toBeDefined();
      });
      await executeCommand('usage.exportByDay', t as never);

      expect(await screen.findByRole('button', { name: t('usage.export.running') })).toBeDisabled();
      expect(screen.getByLabelText(t('usage.filter.period'))).toBeEnabled();
      finish(exported());
      expect(await screen.findByRole('button', { name: t('usage.export.action') })).toBeEnabled();
    });
  });

  describe('the commands and the shortcuts — B-22, S-85', () => {
    it('opens the screen from anywhere by Mod+K U, and lists its shortcuts in its help', async () => {
      usageBackend();
      const mounted = mountApp('/rules');
      const user = userEvent.setup();
      await screen.findByRole('link', { name: t('usage.navigation.entry') });

      await user.keyboard('{Control>}k{/Control}u');
      await waitFor(() => {
        expect(mounted.path()).toBe('/usage');
      });

      await user.click(await screen.findByRole('button', { name: t('help.panel.open') }));
      const shortcuts = await screen.findByRole('region', { name: t('help.section.shortcuts') });
      expect(within(shortcuts).getByText(t('usage.command.export'))).toBeVisible();
      expect(within(shortcuts).getByText(t('usage.navigation.entry'))).toBeVisible();
    });

    it('views the chart as a table, and opens the settings, from the palette', async () => {
      usageBackend();
      const mounted = mountApp('/usage?tab=folders');
      await screen.findByRole('heading', { level: 1, name: t('usage.screen.title') });

      await waitFor(() => {
        expect(commandRegistry.command('usage.viewAsTable')).toBeDefined();
      });
      await executeCommand('usage.viewAsTable', t as never);
      await waitFor(() => {
        expect(mounted.search()).toMatchObject({ tab: 'overview', table: true });
      });

      await executeCommand('usage.settings', t as never);
      expect(await screen.findByRole('dialog', { name: t('usage.settings.title') })).toBeVisible();
    });
  });

  describe('the help — B-22, S-83, S-84', () => {
    it('has every part, and each "learn more" opens the right one — S-83', async () => {
      usageBackend();
      mountApp('/usage');
      const user = userEvent.setup();

      await user.click(
        await screen.findByRole('button', {
          name: t('help.learnMore.label', { topic: t('usage.topic.chart') }),
        }),
      );

      const help = await screen.findByRole('complementary', { name: /Help/ });
      for (const key of [
        'usage.help.tokensHeading',
        'usage.help.cacheHeading',
        'usage.help.cacheHitHeading',
        'usage.help.estimateHeading',
        'usage.help.includedHeading',
        'usage.help.daysHeading',
        'usage.help.retentionHeading',
        'usage.help.basisHeading',
        'usage.help.exportHeading',
        'engines.claude.usage.helpSubscriptionHeading',
        'engines.claude.usage.helpLimitsHeading',
      ]) {
        expect(within(help).getByRole('heading', { name: t(key) })).toBeInTheDocument();
      }
      await waitFor(() => {
        expect(document.getElementById('help-usage-chart')).toHaveFocus();
      });

      await user.click(
        screen.getByRole('button', {
          name: t('help.learnMore.label', { topic: t('usage.topic.included') }),
        }),
      );
      await waitFor(() => {
        expect(document.getElementById('help-usage-included')).toHaveFocus();
      });
    });

    it('names every icon control, with a tooltip of the same words — S-84', async () => {
      usageBackend();
      mountApp('/usage/sessions/sess_1?preset=7d');
      await screen.findByRole('group', { name: t('usage.chart.label') });
      await screen.findByRole('heading', { name: 'Fix the login' });

      // The bars of the chart show no icon: their numbers are their name and the details under the
      // chart, read on focus (S-72).
      const iconOnly = [...screen.getAllByRole('button'), ...screen.queryAllByRole('link')].filter(
        (control) =>
          (control.textContent ?? '').trim() === '' && !control.hasAttribute('data-bucket'),
      );
      expect(iconOnly.length).toBeGreaterThan(3);
      for (const control of iconOnly) {
        expect(control.getAttribute('aria-label') ?? '', control.outerHTML).not.toBe('');
        expect(control, control.outerHTML).toHaveAttribute('data-state');
      }
    });
  });

  describe('kept true by the stream — B-14', () => {
    it('reads again once a turn ends, a burst of them being one read — S-67, S-68', async () => {
      const listeners: ((frame: never) => void)[] = [];
      const real = wsClient.onSessionFrame.bind(wsClient);
      vi.spyOn(wsClient, 'onSessionFrame').mockImplementation((listener) => {
        listeners.push(listener as never);
        return real(listener);
      });
      const get = usageBackend();
      mountApp('/usage');
      await waitFor(() => {
        expect(callsTo(get, '/usage/summary')).toHaveLength(1);
      });
      await screen.findByRole('group', { name: 'Use by model, one bar per period' });
      const series = callsTo(get, '/usage/timeseries').length;

      const frame = (type: string, seq: number) =>
        ({
          v: 1,
          id: `f${String(seq)}`,
          kind: 'event',
          type,
          sessionId: 's1',
          seq,
          ts: '',
          payload: {},
        }) as never;
      for (const each of listeners) each(frame('message.delta', 1));
      for (let seq = 2; seq < 7; seq += 1) {
        for (const each of listeners) each(frame('turn.completed', seq));
      }

      await waitFor(() => {
        expect(callsTo(get, '/usage/summary')).toHaveLength(2);
      });
      expect(callsTo(get, '/usage/timeseries')).toHaveLength(series + 1);
      await new Promise((resolve) => setTimeout(resolve, 900));
      expect(callsTo(get, '/usage/summary')).toHaveLength(2);
      expect(callsTo(get, '/usage/settings')).toHaveLength(1);
    });
  });

  describe('the time zone and the manual rate — B-13, D-04', () => {
    it("records the browser's zone on the first visit", async () => {
      usageBackend({ settings: () => Promise.resolve({ timeZone: null, rate: null }) });
      const put = vi
        .spyOn(api, 'put')
        .mockImplementation((_path, body) => Promise.resolve(body as never));
      mountApp('/usage');

      await waitFor(() => {
        expect(put).toHaveBeenCalledWith('/usage/settings', {
          timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
          rate: null,
        });
      });
      expect(put).toHaveBeenCalledTimes(1);
    });

    it('changes the zone and sets a rate, shown beside every cost as an approximation', async () => {
      usageBackend({
        summary: (path) =>
          Promise.resolve(
            aSummary({ timeZone: new URLSearchParams(path.split('?')[1]).get('tz') ?? ZONE }),
          ),
      });
      const put = vi
        .spyOn(api, 'put')
        .mockImplementation((_path, body) => Promise.resolve(body as never));
      mountApp('/usage');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: t('usage.summary.changeZone') }));
      const dialog = await screen.findByRole('dialog', { name: t('usage.settings.title') });
      await user.selectOptions(
        within(dialog).getByLabelText(t('usage.settings.timeZone')),
        'Europe/Lisbon',
      );
      await user.click(within(dialog).getByLabelText(t('usage.settings.rateEnabled')));
      expect(within(dialog).getByRole('alert')).toHaveTextContent(t('usage.settings.rateInvalid'));
      await user.type(within(dialog).getByLabelText(t('usage.settings.currency')), 'brl');
      await user.type(within(dialog).getByLabelText(t('usage.settings.value')), '5,5');
      await user.click(within(dialog).getByRole('button', { name: t('usage.settings.save') }));

      await waitFor(() => {
        expect(put).toHaveBeenCalledWith('/usage/settings', {
          timeZone: 'Europe/Lisbon',
          rate: expect.objectContaining({ currency: 'BRL', value: '5.5' }) as unknown,
        });
      });
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(await screen.findByText('Days in Europe/Lisbon.', { exact: false })).toBeDefined();
      expect((await screen.findAllByText(/≈ R\$\s?6\.88 \(approximate/)).length).toBeGreaterThan(0);
    });

    it('says why a zone was refused, and keeps the dialog open', async () => {
      usageBackend();
      vi.spyOn(api, 'put').mockRejectedValue(
        aUsageError('INVALID_INPUT', 'usage.error.timeZoneUnknown', { timeZone: 'Mars/Base' }),
      );
      mountApp('/usage');
      const user = userEvent.setup();

      await user.click(await screen.findByRole('button', { name: t('usage.summary.changeZone') }));
      const dialog = await screen.findByRole('dialog', { name: t('usage.settings.title') });
      await user.click(within(dialog).getByRole('button', { name: t('usage.settings.save') }));

      expect(
        await within(dialog).findByText(
          t('usage.error.timeZoneUnknown', { timeZone: 'Mars/Base' }),
        ),
      ).toBeVisible();
      await user.click(within(dialog).getByRole('button', { name: t('usage.settings.cancel') }));
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
    });

    it('still works when the settings cannot be read, in the browser zone', async () => {
      const get = usageBackend({
        settings: () => Promise.reject(aUsageError('INTERNAL_ERROR', 'common.error.unexpected')),
      });
      mountApp('/usage');

      await waitFor(() => {
        expect(callsTo(get, '/usage/summary')[0]?.get('tz')).toBe(
          Intl.DateTimeFormat().resolvedOptions().timeZone,
        );
      });
    });
  });

  it('writes money in the active language — S-81', async () => {
    usageBackend({
      summary: () =>
        Promise.resolve(
          aSummary({
            cards: {
              today: {
                from: 'a',
                to: 'b',
                totals: totalsOf({ costUsd: '0.004000' }),
                previous: totalsOf(),
              },
              last7Days: {
                from: 'a',
                to: 'b',
                totals: totalsOf({ costUsd: '1.230000' }),
                previous: totalsOf(),
              },
              month: {
                from: 'a',
                to: 'b',
                totals: totalsOf({ costUsd: '0.000000' }),
                previous: totalsOf(),
              },
            },
          }),
        ),
    });
    mountApp('/usage', 'pt-BR');
    const tPt = translator('pt-BR');

    const list = await screen.findByRole('list', { name: tPt('usage.card.label') });
    await waitFor(() => {
      expect(list.textContent?.replaceAll(' ', ' ')).toContain('US$ 1,23');
    });
    expect(list.textContent?.replaceAll(' ', ' ')).toContain('< US$ 0,01');
    expect(list.textContent?.replaceAll(' ', ' ')).toContain('US$ 0,00');
  });

  it('exports by day from the menu, and by turn from its command', async () => {
    usageBackend();
    const bytes = vi.spyOn(api, 'bytes').mockResolvedValue(exported());
    vi.spyOn(download, 'saveFile').mockImplementation(() => undefined);
    mountApp('/usage');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: t('usage.export.action') }));
    await user.click(await screen.findByRole('menuitem', { name: t('usage.export.byDay') }));
    await screen.findByText(t('usage.export.saved', { name: 'usage-2026-09.csv' }));
    expect(bytes.mock.calls[0]?.[0]).toContain('level=day');

    await executeCommand('usage.export', t as never);
    await waitFor(() => {
      expect(bytes.mock.calls[1]?.[0]).toContain('level=turn');
    });
  });

  it('turns the table off again from the palette, and moves between the tabs by the address', async () => {
    usageBackend();
    const mounted = mountApp('/usage?table=true');
    const user = userEvent.setup();
    await screen.findByRole('table', { name: t('usage.chart.tableCaption') });

    await executeCommand('usage.viewAsTable', t as never);
    await waitFor(() => {
      expect(mounted.search()['table']).toBeUndefined();
    });

    await user.click(screen.getByRole('tab', { name: t('usage.tab.models') }));
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ tab: 'models' });
    });
    expect(await screen.findByRole('table', { name: t('usage.table.captionModel') })).toBeVisible();
  });

  it('shows the body of a tab a later phase registers, through the same path — B-05', async () => {
    const undo = usageTabs.register({
      id: 'budgets',
      position: 600,
      labelKey: 'usage.tab.models',
      icon: Wallet,
      Body: ({ view }) => <p data-testid="budgets-body">{view.search.tab}</p>,
    });
    try {
      usageBackend();
      mountApp('/usage?tab=budgets');

      expect(await screen.findByTestId('budgets-body')).toHaveTextContent('budgets');
    } finally {
      undo();
    }
  });

  it('says how many turns of unknown cost are left out of the sums', async () => {
    usageBackend({
      summary: () => Promise.resolve(aSummary({ totals: totalsOf({ unknownCostTurns: 3 }) })),
    });
    mountApp('/usage');

    expect(await screen.findByText(t('usage.summary.unknownCost', { turns: 3 }))).toBeVisible();
  });

  it('keeps the day a rate was informed, as typed', async () => {
    usageBackend({
      settings: () =>
        Promise.resolve({
          timeZone: ZONE,
          rate: { currency: 'EUR', value: '0.9', informedOn: '2026-09-01' },
        }),
    });
    const put = vi
      .spyOn(api, 'put')
      .mockImplementation((_path, body) => Promise.resolve(body as never));
    mountApp('/usage');
    const user = userEvent.setup();

    expect((await screen.findAllByText(/approximate, rate of 2026-09-01/)).length).toBeGreaterThan(
      0,
    );
    await user.click(screen.getByRole('button', { name: t('usage.summary.changeZone') }));
    const dialog = await screen.findByRole('dialog', { name: t('usage.settings.title') });
    fireEvent.change(within(dialog).getByLabelText(t('usage.settings.informedOn')), {
      target: { value: '2026-09-20' },
    });
    await user.click(within(dialog).getByRole('button', { name: t('usage.settings.save') }));

    await waitFor(() => {
      expect(put).toHaveBeenCalledWith('/usage/settings', {
        timeZone: ZONE,
        rate: { currency: 'EUR', value: '0.9', informedOn: '2026-09-20' },
      });
    });
  });
});
