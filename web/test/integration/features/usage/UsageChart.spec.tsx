import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { REDUCED_MOTION_QUERY } from '@/features/usage/components/UsageChartPlot';
import { DESKTOP_QUERY } from '@/shared/hooks/useMediaQuery';
import { mountApp } from '../../../support/app';
import { anEngineDto, anEngineList, FEWER_CAPABILITIES } from '../../../support/engines';
import { translator } from '../../../support/render';
import { aSeries, aUsageError, callsTo, usageBackend, ZERO } from '../../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** A browser that answers the desktop width and, when asked, the wish for less motion. */
function aBrowser({ reducedMotion }: { readonly reducedMotion: boolean }): void {
  vi.stubGlobal(
    'matchMedia',
    vi.fn((query: string) => ({
      matches: query === DESKTOP_QUERY || (query === REDUCED_MOTION_QUERY && reducedMotion),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    })),
  );
}

/** The bars of the chart, each a button. */
async function bars(): Promise<HTMLElement[]> {
  const group = await screen.findByRole('group', { name: t('usage.chart.label') });
  return within(group).getAllByRole('button');
}

describe('the chart of the usage screen — plan 16, B-16', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('colours each model by a token of the theme, never a literal colour, the same in both themes — S-71', async () => {
    usageBackend();
    const { container } = mountApp('/usage');
    await bars();

    const fills = (): string[] =>
      [...container.querySelectorAll('svg[data-motion] rect')].map(
        (rect) => rect.getAttribute('class') ?? '',
      );
    const light = fills();

    expect(light.length).toBeGreaterThan(0);
    for (const each of light) {
      expect(each).toMatch(/\bfill-chart-[1-6]\b/);
      expect(each).toContain('stroke-background');
    }
    expect(container.querySelector('svg[data-motion] [fill]:not(polyline)')).toBeNull();
    // "Others" always takes the sixth token; the models keep the order of the legend.
    expect(container.querySelector('rect[data-model=""]')).toHaveClass('fill-chart-6');
    expect(container.querySelector('rect[data-model="model-a"]')).toHaveClass('fill-chart-1');

    document.documentElement.classList.add('dark');
    try {
      expect(fills()).toEqual(light);
    } finally {
      document.documentElement.classList.remove('dark');
    }
  });

  it('is reached by the keys, one bar at a time, each announcing its value and its models — S-72', async () => {
    usageBackend();
    mountApp('/usage');
    const user = userEvent.setup();

    const [first, biggest, empty] = await bars();
    // The biggest day is the one the chart opens on, and the only tab stop.
    expect(biggest).toHaveAttribute('tabindex', '0');
    expect(first).toHaveAttribute('tabindex', '-1');
    expect(biggest).toHaveAccessibleName(
      t('usage.chart.bar', {
        day: 'Sep 24',
        total: '$6.80',
        parts: 'model-a $5.00, model-b $1.00, and Others $0.80',
      }),
    );

    biggest?.focus();
    await user.keyboard('{ArrowRight}');
    expect(empty).toHaveFocus();
    expect(empty).toHaveAccessibleName(t('usage.chart.barEmpty', { day: 'Sep 25' }));
    await user.keyboard('{Home}');
    expect(first).toHaveFocus();
    await user.keyboard('{End}');
    expect(empty).toHaveFocus();
    await user.keyboard('{ArrowLeft}');
    expect(biggest).toHaveFocus();
    await user.keyboard('x');
    expect(biggest).toHaveFocus();
    expect(screen.getByTestId('usage-chart-details')).toHaveTextContent('Sep 24');
  });

  it('describes itself in a sentence, and shows the same numbers as a table — S-72', async () => {
    usageBackend();
    const mounted = mountApp('/usage');
    const user = userEvent.setup();
    await bars();

    expect(
      screen.getByText(
        t('usage.chart.summary', {
          from: 'Sep 23',
          to: 'Sep 25',
          total: '$8.80',
          day: 'Sep 24',
          dayTotal: '$6.80',
          model: 'model-a',
        }),
      ),
    ).toBeVisible();

    await user.click(screen.getByRole('button', { name: t('usage.chart.asTable') }));

    const table = await screen.findByRole('table', { name: t('usage.chart.tableCaption') });
    const row = within(table).getByRole('row', { name: /Sep 24/ });
    expect(
      within(row)
        .getAllByRole('cell')
        .map((cell) => cell.textContent),
    ).toEqual(['$5.00', '$1.00', '$0.80', '$6.80']);
    expect(mounted.search()).toMatchObject({ table: true });
    expect(screen.queryByRole('group', { name: t('usage.chart.label') })).toBeNull();
    // The box the table scrolls in is reached by the keyboard — axe scrollable-region-focusable (S-122).
    expect(table.parentElement).toHaveAttribute('tabindex', '0');

    await user.click(screen.getByRole('button', { name: t('usage.chart.asChart') }));
    expect(await bars()).toHaveLength(3);
  });

  it('grows the bars in — and does not, with prefers-reduced-motion — S-73', async () => {
    aBrowser({ reducedMotion: true });
    usageBackend();
    const { container, unmount } = mountApp('/usage');
    await bars();

    expect(container.querySelector('svg[data-motion]')).toHaveAttribute('data-motion', 'none');
    expect((container.querySelector('svg g[style]') as SVGElement).style.transition).toBe('none');
    unmount();

    aBrowser({ reducedMotion: false });
    const again = mountApp('/usage');
    await bars();
    expect(again.container.querySelector('svg[data-motion]')).toHaveAttribute(
      'data-motion',
      'grow',
    );
  });

  it('switches between cost and tokens, and keeps the choice in the address', async () => {
    usageBackend();
    const mounted = mountApp('/usage');
    const user = userEvent.setup();
    await bars();

    await user.click(screen.getByRole('button', { name: t('usage.chart.metricTokens') }));

    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ metric: 'tokens' });
    });
    const [, biggest] = await bars();
    expect(biggest).toHaveAccessibleName(
      t('usage.chart.bar', {
        day: 'Sep 24',
        total: '900',
        parts: 'model-a 600, model-b 200, and Others 100',
      }),
    );
  });

  it('isolates a model of the legend, and filters the screen to the day of a bar', async () => {
    const get = usageBackend();
    const mounted = mountApp('/usage');
    const user = userEvent.setup();
    await bars();

    const legendButton = (): HTMLElement =>
      within(screen.getByRole('list', { name: t('usage.chart.legend') })).getByRole('button', {
        name: 'model-b',
      });
    await user.click(legendButton());
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ model: ['model-b'] });
    });
    await waitFor(() => {
      expect(legendButton()).toHaveAttribute('aria-pressed', 'true');
    });
    await user.click(legendButton());
    await waitFor(() => {
      expect(mounted.search()['model']).toBeUndefined();
    });

    await user.click(
      screen.getByRole('button', { name: t('usage.chart.pick', { day: 'Sep 24' }) }),
    );
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({
        preset: 'custom',
        from: '2026-09-24',
        to: '2026-09-24',
      });
    });
    await waitFor(() => {
      expect(callsTo(get, '/usage/timeseries').at(-1)?.get('from')).toBe('2026-09-24');
    });
  });

  it('picks a whole week, or a whole month, from a bar of one', async () => {
    usageBackend({
      series: () =>
        Promise.resolve(
          aSeries({
            granularity: 'month',
            buckets: [{ start: '2025-02-01', totals: { ...ZERO, turns: 1 }, models: [] }],
          }),
        ),
    });
    const mounted = mountApp('/usage?preset=custom&from=2025-01-01&to=2026-09-24');
    const user = userEvent.setup();
    await bars();

    await user.click(
      screen.getByRole('button', { name: t('usage.chart.pick', { day: 'Feb 2025' }) }),
    );
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ from: '2025-02-01', to: '2025-02-28' });
    });
  });

  it('teaches what to do with an empty period, and says why it failed with the way to try again — S-66', async () => {
    const series = vi
      .fn<() => Promise<unknown>>()
      .mockRejectedValueOnce(
        aUsageError('USAGE_RANGE_TOO_LONG', 'usage.error.rangeTooLong', { maxDays: 1096 }),
      )
      .mockResolvedValue(aSeries({ buckets: [{ start: '2026-09-25', totals: ZERO, models: [] }] }));
    usageBackend({ series });
    mountApp('/usage');
    const user = userEvent.setup();

    const failure = await screen.findByText(t('usage.error.rangeTooLong', { maxDays: 1096 }));
    await user.click(
      within(failure.closest('[role="alert"]') as HTMLElement).getByRole('button', {
        name: t('common.action.retry'),
      }),
    );
    expect(await screen.findByText(t('usage.chart.emptyTitle'))).toBeVisible();
  });

  it('holds the shape of the chart while it loads — S-66', async () => {
    usageBackend({ series: () => new Promise(() => undefined) });
    mountApp('/usage');

    expect(await screen.findByLabelText(t('usage.chart.loading'))).toBeVisible();
  });

  it('shows tokens only, and "not reported" for the cost, when no agent reports one — B-15', async () => {
    usageBackend({
      engines: () =>
        Promise.resolve(
          anEngineList({ engines: [anEngineDto({ capabilities: FEWER_CAPABILITIES })] }),
        ),
    });
    mountApp('/usage');
    await bars();

    expect(screen.queryByRole('button', { name: t('usage.chart.metricCost') })).toBeNull();
    const list = screen.getByRole('list', { name: t('usage.card.label') });
    expect(
      within(list).getAllByText(t('usage.money.notReported', { agent: 'Claude' })),
    ).toHaveLength(3);
    expect(list).not.toHaveTextContent('$0.00');
  });

  it('shows the details of the bar under the pointer, and of the bar tapped', async () => {
    usageBackend();
    mountApp('/usage');
    const user = userEvent.setup();
    const [first, , last] = await bars();

    await user.hover(first as HTMLElement);
    expect(screen.getByTestId('usage-chart-details')).toHaveTextContent('Sep 23');
    await user.click(last as HTMLElement);
    expect(screen.getByTestId('usage-chart-details')).toHaveTextContent('Sep 25');
    expect(last).toHaveAttribute('aria-pressed', 'true');
  });

  it('picks the seven days of a week from a bar of one', async () => {
    usageBackend({
      series: () =>
        Promise.resolve(
          aSeries({
            granularity: 'week',
            buckets: [{ start: '2026-09-21', totals: { ...ZERO, turns: 1 }, models: [] }],
          }),
        ),
    });
    const mounted = mountApp('/usage?preset=custom&from=2026-06-01&to=2026-09-24');
    const user = userEvent.setup();
    await bars();

    await user.click(
      screen.getByRole('button', { name: t('usage.chart.pick', { day: 'Sep 21' }) }),
    );
    await waitFor(() => {
      // The week runs past the end of the period: the period's end is kept.
      expect(mounted.search()).toMatchObject({ from: '2026-09-21', to: '2026-09-24' });
    });
  });
});
