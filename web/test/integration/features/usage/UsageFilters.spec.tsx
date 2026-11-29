import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { addDays, todayIn } from '@/features/usage/lib/usage-period';
import { mountApp } from '../../../support/app';
import { translator } from '../../../support/render';
import { callsTo, usageBackend, ZONE } from '../../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The chips of the filters in effect, by what they say. */
function chips(): string[] {
  const list = screen.queryByRole('list', { name: t('usage.filter.active') });
  return list === null
    ? []
    : within(list)
        .getAllByRole('listitem')
        .map((item) => item.textContent ?? '');
}

describe('the filters of the usage screen — plan 16, B-18', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('keeps the period in the address, and the same filter twice is one step of history — S-75', async () => {
    const get = usageBackend();
    const mounted = mountApp('/usage');
    const user = userEvent.setup();
    const period = await screen.findByLabelText(t('usage.filter.period'));
    const steps = mounted.router.history.length;

    await user.selectOptions(period, 'lastMonth');
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ preset: 'lastMonth' });
    });
    expect(mounted.router.history.length).toBe(steps + 1);

    // Picking it again asks for nothing new and adds no step.
    fireEvent.change(screen.getByLabelText(t('usage.filter.period')), {
      target: { value: 'lastMonth' },
    });
    expect(mounted.router.history.length).toBe(steps + 1);

    const today = todayIn(ZONE);
    const lastMonthEnd = addDays(`${today.slice(0, 7)}-01`, -1);
    await waitFor(() => {
      expect(callsTo(get, '/usage/timeseries').at(-1)?.get('to')).toBe(lastMonthEnd);
    });
    expect(chips()).toEqual([t('usage.preset.lastMonth')]);
  });

  it('checks a custom period as it is typed, and never sends one out of order or too long — S-76', async () => {
    const get = usageBackend();
    const mounted = mountApp('/usage?preset=custom&from=2026-09-01&to=2026-09-10');
    const user = userEvent.setup();

    const from = await screen.findByLabelText(t('usage.filter.from', { timeZone: ZONE }));
    const to = screen.getByLabelText(t('usage.filter.to', { timeZone: ZONE }));
    const apply = screen.getByRole('button', { name: t('usage.filter.apply') });
    expect(apply).toBeDisabled();

    fireEvent.change(from, { target: { value: '2026-09-20' } });
    expect(await screen.findByRole('alert')).toHaveTextContent(t('usage.filter.outOfOrder'));
    expect(apply).toBeDisabled();

    fireEvent.change(from, { target: { value: '2020-01-01' } });
    expect(screen.getByRole('alert')).toHaveTextContent(
      t('usage.error.rangeTooLong', { maxDays: 1096 }),
    );
    expect(apply).toBeDisabled();
    expect(
      callsTo(get, '/usage/timeseries').every((asked) => asked.get('from') === '2026-09-01'),
    ).toBe(true);

    fireEvent.change(from, { target: { value: '2026-09-02' } });
    fireEvent.change(to, { target: { value: '2026-09-05' } });
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(apply);

    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ from: '2026-09-02', to: '2026-09-05' });
    });
    await waitFor(() => {
      expect(callsTo(get, '/usage/timeseries').at(-1)?.get('from')).toBe('2026-09-02');
    });
  });

  it('says what is wrong with a link whose period is out of order, and asks nothing for it — S-76', async () => {
    const get = usageBackend();
    mountApp('/usage?preset=custom&from=2026-09-10&to=2026-09-01');

    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent(
      t('usage.filter.outOfOrder'),
    );
    // The cards still show — they are today, the last 7 days and this month whatever the period.
    await waitFor(() => {
      expect(callsTo(get, '/usage/summary')).not.toHaveLength(0);
    });
    expect(callsTo(get, '/usage/timeseries')).toHaveLength(0);
    expect(screen.getByRole('button', { name: t('usage.export.action') })).toBeDisabled();
  });

  it('offers the models and the folders of the period, removable one by one, and clears them all', async () => {
    usageBackend();
    const mounted = mountApp('/usage');
    const user = userEvent.setup();

    const models = await screen.findByRole('group', { name: t('usage.filter.models') });
    await user.click(await within(models).findByRole('button', { name: 'model-a' }));
    await user.click(within(models).getByRole('button', { name: 'model-b' }));
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ model: ['model-a', 'model-b'] });
    });

    const folder = screen.getByLabelText(t('usage.filter.folder'));
    await user.type(folder, '/home/u/pro');
    expect(mounted.search()['folder']).toBeUndefined();
    await user.type(folder, 'jects/alpha');
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ folder: '/home/u/projects/alpha' });
    });

    await user.selectOptions(screen.getByLabelText(t('usage.filter.granularity')), 'week');
    await waitFor(() => {
      expect(chips()).toEqual(['model-a', 'model-b', 'alpha', t('usage.filter.granularityWeek')]);
    });

    await user.click(
      screen.getByRole('button', { name: t('usage.filter.remove', { filter: 'model-a' }) }),
    );
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ model: ['model-b'] });
    });
    await user.click(within(models).getByRole('button', { name: 'model-b' }));
    await waitFor(() => {
      expect(mounted.search()['model']).toBeUndefined();
    });

    await user.click(
      screen.getByRole('button', { name: t('usage.filter.remove', { filter: 'alpha' }) }),
    );
    await waitFor(() => {
      expect(screen.getByLabelText(t('usage.filter.folder'))).toHaveValue('');
    });

    await user.click(
      screen.getAllByRole('button', { name: t('usage.filter.clear') })[0] as HTMLElement,
    );
    await waitFor(() => {
      expect(chips()).toEqual([]);
    });
    expect(mounted.search()).toMatchObject({ preset: '30d' });
    expect(mounted.search()['granularity']).toBeUndefined();
  });

  it('switches to a custom period from the current one, and back to a preset', async () => {
    usageBackend();
    const mounted = mountApp('/usage?preset=7d');
    const user = userEvent.setup();

    await user.selectOptions(await screen.findByLabelText(t('usage.filter.period')), 'custom');
    const today = todayIn(ZONE);
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({
        preset: 'custom',
        from: addDays(today, -6),
        to: today,
      });
    });
    expect(chips()[0]).toContain(' to ');

    await user.click(
      screen.getByRole('button', { name: t('usage.filter.remove', { filter: chips()[0] }) }),
    );
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ preset: '30d' });
    });
    expect(mounted.search()['from']).toBeUndefined();
  });

  it('goes back to the automatic granularity, a cleared folder and the last model removed', async () => {
    usageBackend();
    const mounted = mountApp(
      '/usage?granularity=day&folder=%2Fhome%2Fu%2Fprojects%2Falpha&model=%22model-a%22',
    );
    const user = userEvent.setup();

    await user.selectOptions(await screen.findByLabelText(t('usage.filter.granularity')), 'auto');
    await waitFor(() => {
      expect(mounted.search()['granularity']).toBeUndefined();
    });

    await user.clear(screen.getByLabelText(t('usage.filter.folder')));
    await waitFor(() => {
      expect(mounted.search()['folder']).toBeUndefined();
    });

    await user.click(
      screen.getByRole('button', { name: t('usage.filter.remove', { filter: 'model-a' }) }),
    );
    await waitFor(() => {
      expect(mounted.search()['model']).toBeUndefined();
    });
  });

  it('keeps "apply" off while a day of a custom period is blank', async () => {
    usageBackend();
    mountApp('/usage?preset=custom&from=2026-09-01&to=2026-09-10');

    const from = await screen.findByLabelText(t('usage.filter.from', { timeZone: ZONE }));
    fireEvent.change(from, { target: { value: '' } });

    expect(screen.getByRole('button', { name: t('usage.filter.apply') })).toBeDisabled();
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
