import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { AppError } from '@/shared/api/errors';
import { useTheme } from '@/shared/hooks/useTheme';
import { mountApp } from '../../../support/app';
import { aReport, anItem, CHECKED_AT, healthBackend, healthRuns } from '../../../support/health';
import { aPage, anEntry, NOT_OPERATOR } from '../../../support/logs';
import { translator } from '../../../support/render';

const t = translator('en');
const ptBR = translator('pt-BR');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** Every reason of the catalogue, each with its explanation and what to do. */
const REASONS = [
  ['HEALTH_CHECK_TIMEOUT', 'checkTimeout'],
  ['HEALTH_CHECK_CRASHED', 'checkCrashed'],
  ['HEALTH_DATABASE_UNREACHABLE', 'databaseUnreachable'],
  ['HEALTH_MIGRATIONS_PENDING', 'migrationsPending'],
  ['HEALTH_MIGRATIONS_AHEAD', 'migrationsAhead'],
  ['HEALTH_ALLOWLIST_INVALID', 'allowlistInvalid'],
  ['HEALTH_ALLOWLIST_ROOT_MISSING', 'allowlistRootMissing'],
  ['HEALTH_SESSIONS_AT_LIMIT', 'sessionsAtLimit'],
  ['HEALTH_PUSH_UNCONFIGURED', 'pushUnconfigured'],
  ['HEALTH_IDENTITY_UNREACHABLE', 'identityUnreachable'],
  ['HEALTH_LOG_BUFFER_EVICTING', 'logBufferEvicting'],
  ['HEALTH_DISK_LOW', 'diskLow'],
  ['HEALTH_LOG_LEVEL_ELEVATED', 'logLevelElevated'],
] as const;

/** A failing report with one item per reason of the core, and the two of an engine. */
function everyReason() {
  return aReport(
    [
      ...REASONS.map(([reason, key], index) =>
        anItem(`check${String(index)}`, {
          status: index % 2 === 0 ? 'fail' : 'warn',
          reason,
          messageKey: `diagnostics.reason.${key}`,
          fixKey: `diagnostics.fix.${key}`,
          params: {},
        }),
      ),
      anItem('engine:claude', {
        category: 'engine',
        engine: { id: 'claude', displayName: 'Claude' },
        status: 'fail',
        reason: 'HEALTH_AGENT_NOT_INSTALLED',
        messageKey: 'diagnostics.reason.agentNotInstalled',
        fixKey: 'engines.claude.health.fixInstall',
        params: { agent: 'Claude', engine: 'claude' },
      }),
      anItem('engine:other', {
        category: 'engine',
        engine: { id: 'other', displayName: 'Other Agent' },
        status: 'fail',
        reason: 'HEALTH_AGENT_NOT_AUTHENTICATED',
        messageKey: 'diagnostics.reason.agentNotAuthenticated',
        fixKey: 'engines.claude.health.fixLogin',
        params: { agent: 'Other Agent', engine: 'other' },
      }),
    ],
    { status: 'fail' },
  );
}

/** The summary of the screen, once a report is on it. */
async function theSummary(): Promise<HTMLElement> {
  return screen.findByRole('region', { name: t('diagnostics.health.summaryLabel') });
}

/** Sets whether the page is visible, as the browser does when the tab is hidden or shown. */
function setVisible(visible: boolean): void {
  vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visible ? 'visible' : 'hidden');
  act(() => {
    document.dispatchEvent(new Event('visibilitychange'));
  });
}

describe('the health screen — plan 18, F3', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.useRealTimers();
    useTheme.setState({ preference: 'system', theme: 'light' });
  });

  describe('what it shows — B-29', () => {
    it('sums up, groups by category with one group per engine, problems first — S-110', async () => {
      healthBackend({
        health: () =>
          Promise.resolve(
            aReport(
              [
                anItem('process', {
                  messageKey: 'diagnostics.check.process',
                  params: { version: '1.2.3', node: '24.1.0' },
                }),
                anItem('database', {
                  category: 'database',
                  messageKey: 'diagnostics.check.database',
                }),
                anItem('engine:claude', {
                  category: 'engine',
                  engine: { id: 'claude', displayName: 'Claude' },
                  messageKey: 'diagnostics.check.engine',
                  params: { agent: 'Claude', version: '2.1.0' },
                }),
                anItem('push', {
                  category: 'mobile',
                  status: 'warn',
                  reason: 'HEALTH_PUSH_UNCONFIGURED',
                  messageKey: 'diagnostics.reason.pushUnconfigured',
                  fixKey: 'diagnostics.fix.pushUnconfigured',
                  params: {},
                }),
                anItem('logLevel', {
                  status: 'warn',
                  reason: 'HEALTH_LOG_LEVEL_ELEVATED',
                  messageKey: 'diagnostics.reason.logLevelElevated',
                  fixKey: 'diagnostics.fix.logLevelElevated',
                  params: {},
                }),
              ],
              { status: 'warn' },
            ),
          ),
      });
      mountApp('/diagnostics/health');

      const summary = await theSummary();
      expect(
        await within(summary).findByRole('heading', {
          name: t('diagnostics.health.problems', { count: 2 }),
        }),
      ).toBeVisible();

      const groups = await screen.findAllByRole('heading', { level: 2 });
      const names = groups.map((heading) => heading.textContent);
      // The groups with a problem first — server (its warning), then the phone — then the rest in
      // their order, the engine named as the item names it — `describe()`'s name, as `GET /engines`.
      expect(names.slice(1, 5)).toEqual([
        t('diagnostics.health.categoryServer'),
        t('diagnostics.health.categoryMobile'),
        t('diagnostics.health.categoryDatabase'),
        'Claude',
      ]);
      const server = screen.getByRole('region', { name: t('diagnostics.health.categoryServer') });
      const titles = within(server)
        .getAllByRole('heading', { level: 3 })
        .map((heading) => heading.textContent);
      expect(titles).toEqual([
        t('diagnostics.checkTitle.logLevel'),
        t('diagnostics.checkTitle.process'),
      ]);
      expect(
        screen.getByText(t('diagnostics.check.process', { version: '1.2.3', node: '24.1.0' })),
      ).toBeVisible();
    });

    it('says all is well when nothing asks anything, and when the check was kept — S-110', async () => {
      healthBackend({
        health: () => Promise.resolve(aReport([anItem('gateway')], { cached: true })),
      });
      mountApp('/diagnostics/health');

      const summary = await theSummary();
      expect(
        await within(summary).findByRole('heading', { name: t('diagnostics.health.allWell') }),
      ).toBeVisible();
      expect(
        within(summary).getByText(
          t('diagnostics.health.checkedAtCached', {
            time: new Date(CHECKED_AT).toLocaleTimeString('en'),
          }),
        ),
      ).toBeVisible();
    });

    it.each([
      ['en', t],
      ['pt-BR', ptBR],
    ] as const)(
      'explains each failing item and what to do, translated in %s — S-109',
      async (locale, translate) => {
        healthBackend({ health: () => Promise.resolve(everyReason()) });
        mountApp('/diagnostics/health', locale);

        await screen.findAllByText(translate('diagnostics.reason.databaseUnreachable'));
        for (const [, key] of REASONS) {
          expect(screen.getByText(translate(`diagnostics.reason.${key}`))).toBeVisible();
          expect(screen.getByText(translate(`diagnostics.fix.${key}`))).toBeVisible();
        }
        expect(
          screen.getByText(translate('diagnostics.reason.agentNotInstalled', { agent: 'Claude' })),
        ).toBeVisible();
        expect(screen.getByText(translate('engines.claude.health.fixInstall'))).toBeVisible();
        expect(
          screen.getByText(
            translate('diagnostics.reason.agentNotAuthenticated', { agent: 'Other Agent' }),
          ),
        ).toBeVisible();
        expect(screen.getAllByText(translate('diagnostics.health.whatToDo'))).toHaveLength(15);
      },
    );

    it('keeps the grid while the first report is on its way', async () => {
      healthBackend({ health: () => new Promise(() => undefined) });
      mountApp('/diagnostics/health');

      expect(
        await screen.findByRole('status', { name: t('diagnostics.health.loading') }),
      ).toBeInTheDocument();
      expect(within(await theSummary()).getByText(t('diagnostics.health.notYet'))).toBeVisible();
    });

    it('opens the details of a check on demand', async () => {
      const user = userEvent.setup();
      healthBackend({
        health: () =>
          Promise.resolve(
            aReport([
              anItem('disk', {
                category: 'resources',
                messageKey: 'diagnostics.check.disk',
                params: { freeMegabytes: 900 },
                details: { freeBytes: 943718400 },
              }),
            ]),
          ),
      });
      mountApp('/diagnostics/health');

      await user.click(await screen.findByText(t('diagnostics.health.details', { ms: 3 })));
      expect(screen.getByText(/943718400/)).toBeVisible();
    });

    it('shows a refusal the backend did answer with, with the way to try again', async () => {
      const get = healthBackend({
        health: () =>
          Promise.reject(new AppError('UNAUTHENTICATED', 'common.error.unauthenticated', 't1')),
      });
      mountApp('/diagnostics/health');

      const alert = await screen.findByRole('alert');
      expect(alert).toHaveTextContent(t('common.error.unauthenticated'));
      const before = get.mock.calls.filter(([path]) => path === '/diagnostics/health').length;
      await userEvent.click(within(alert).getByRole('button', { name: t('common.action.retry') }));
      await waitFor(() => {
        expect(get.mock.calls.filter(([path]) => path === '/diagnostics/health').length).toBe(
          before + 1,
        );
      });
    });
  });

  describe('when the backend does not answer — S-111', () => {
    it('says so on this side, keeps the last check that came, and tries again later each time', async () => {
      let down = false;
      const get = healthBackend({
        health: () =>
          down
            ? Promise.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 't1'))
            : Promise.resolve(aReport([anItem('gateway')])),
      });
      mountApp('/diagnostics/health');
      await screen.findByText(t('diagnostics.check.gateway', { connections: 2 }));

      down = true;
      vi.useFakeTimers({ shouldAdvanceTime: true });
      setVisible(false);
      setVisible(true);

      expect(
        await screen.findByText(
          t('diagnostics.health.unreachableLast', {
            time: new Date(CHECKED_AT).toLocaleTimeString('en'),
          }),
        ),
      ).toBeVisible();
      expect(screen.getByText(t('diagnostics.check.gateway', { connections: 2 }))).toBeVisible();

      const asked = (): number =>
        get.mock.calls.filter(([path]) => path === '/diagnostics/health').length;
      const once = asked();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(4_100);
      });
      expect(asked()).toBeGreaterThan(once);
    });

    it('says so with nothing to show when the first check never came', async () => {
      healthBackend({
        health: () =>
          Promise.reject(new AppError('SERVICE_UNAVAILABLE', 'common.error.unavailable', 't1')),
      });
      mountApp('/diagnostics/health');

      expect(await screen.findByText(t('diagnostics.health.unreachable'))).toBeVisible();
    });
  });

  describe('checking again — B-24, B-28', () => {
    it('checks everything again, and says how long to wait when it is too often — S-88', async () => {
      const user = userEvent.setup();
      healthBackend();
      const post = healthRuns(() =>
        Promise.reject(
          new AppError('RATE_LIMITED', 'common.error.rateLimited', 't1', {
            scope: 'health',
            retryAfterSeconds: 42,
          }),
        ),
      );
      mountApp('/diagnostics/health');

      await user.click(
        await screen.findByRole('button', { name: t('diagnostics.health.checkAgain') }),
      );

      expect(post).toHaveBeenCalledWith('/diagnostics/health/run', {});
      expect(
        await screen.findByText(t('diagnostics.health.rateLimited', { seconds: 42 })),
      ).toBeVisible();
    });

    it('shows another refusal of a run as an error', async () => {
      const user = userEvent.setup();
      healthBackend();
      healthRuns(() => Promise.reject(new AppError('FORBIDDEN', 'common.error.forbidden', 't1')));
      mountApp('/diagnostics/health');

      await user.click(
        await screen.findByRole('button', { name: t('diagnostics.health.checkAgain') }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.forbidden'));
    });

    it('checks only one item, and puts its new answer in place — "check only this one"', async () => {
      const user = userEvent.setup();
      healthBackend({
        health: () =>
          Promise.resolve(
            aReport(
              [
                anItem('database', {
                  category: 'database',
                  status: 'fail',
                  reason: 'HEALTH_DATABASE_UNREACHABLE',
                  messageKey: 'diagnostics.reason.databaseUnreachable',
                  fixKey: 'diagnostics.fix.databaseUnreachable',
                }),
                anItem('gateway'),
              ],
              { status: 'fail' },
            ),
          ),
      });
      const post = healthRuns(() =>
        Promise.resolve(
          aReport([
            anItem('database', { category: 'database', messageKey: 'diagnostics.check.database' }),
          ]),
        ),
      );
      mountApp('/diagnostics/health');

      await user.click(
        await screen.findByRole('button', {
          name: t('diagnostics.health.checkOne', { name: t('diagnostics.checkTitle.database') }),
        }),
      );

      expect(post).toHaveBeenCalledWith('/diagnostics/health/run', { checks: ['database'] });
      expect(await screen.findByText(t('diagnostics.check.database'))).toBeVisible();
      expect(
        within(await theSummary()).getByRole('heading', { name: t('diagnostics.health.allWell') }),
      ).toBeVisible();
    });

    it('checks again from the keyboard, with "R" — S-116', async () => {
      const user = userEvent.setup();
      healthBackend();
      const post = healthRuns(() => Promise.resolve(aReport([anItem('gateway')])));
      mountApp('/diagnostics/health');

      await theSummary();
      await screen.findByText(t('diagnostics.check.gateway', { connections: 2 }));
      await user.keyboard('r');
      await waitFor(() => {
        expect(post).toHaveBeenCalledWith('/diagnostics/health/run', {});
      });
    });
  });

  describe('every minute, only while visible — S-114', () => {
    it('checks again on its own while visible, pauses while hidden, and checks at once on coming back', async () => {
      vi.useFakeTimers({ shouldAdvanceTime: true });
      const get = healthBackend();
      mountApp('/diagnostics/health');
      await screen.findByText(t('diagnostics.check.gateway', { connections: 2 }));
      const asked = (): number =>
        get.mock.calls.filter(([path]) => path === '/diagnostics/health').length;

      const first = asked();
      await act(async () => {
        await vi.advanceTimersByTimeAsync(60_000);
      });
      expect(asked()).toBe(first + 1);

      setVisible(false);
      await act(async () => {
        await vi.advanceTimersByTimeAsync(180_000);
      });
      expect(asked()).toBe(first + 1);

      setVisible(true);
      await waitFor(() => {
        expect(asked()).toBe(first + 2);
      });
    });
  });

  describe('for whoever operates', () => {
    it('leads each check to its lines in the logs, by the trace of the run', async () => {
      const user = userEvent.setup();
      healthBackend();
      const app = mountApp('/diagnostics/health');

      await user.click(await screen.findByRole('link', { name: t('diagnostics.health.seeLogs') }));
      await waitFor(() => {
        expect(app.path()).toBe('/diagnostics/logs');
      });
      expect(app.search()).toMatchObject({ traceId: 'trace-health-1' });
    });

    it('offers the probe its engine brings, says what it spends, and shows what it found — B-26', async () => {
      const user = userEvent.setup();
      healthBackend({
        health: () =>
          Promise.resolve(
            aReport([
              anItem('claude.installation', {
                category: 'engine',
                engine: { id: 'claude', displayName: 'Claude' },
                messageKey: 'engines.claude.health.installation',
                params: { sdk: '0.3.0', cli: '2.1.0' },
              }),
            ]),
          ),
      });
      const post = healthRuns(() =>
        Promise.resolve({
          result: 'ok',
          model: 'claude-sonnet-5',
          latencyMs: 812,
          costUsd: '0.0012',
          reason: null,
          at: CHECKED_AT,
        }),
      );
      mountApp('/diagnostics/health');

      expect(
        await screen.findByRole('heading', {
          name: t('engines.claude.diagnostics.installationTitle'),
        }),
      ).toBeVisible();
      expect(screen.getByText(t('engines.claude.diagnostics.probeCost'))).toBeVisible();
      await user.click(
        screen.getByRole('button', { name: t('engines.claude.diagnostics.probeAction') }),
      );

      expect(post).toHaveBeenCalledWith('/engines/claude/diagnostics/probe', {});
      expect(
        await screen.findByText(new RegExp(t('engines.claude.diagnostics.probeOk'))),
      ).toBeVisible();
    });

    it('says why the probe did not run — one at a time', async () => {
      const user = userEvent.setup();
      healthBackend({
        health: () =>
          Promise.resolve(
            aReport([
              anItem('engine:claude', {
                category: 'engine',
                engine: { id: 'claude', displayName: 'Claude' },
                messageKey: 'diagnostics.check.engine',
                params: { agent: 'Claude', version: '2' },
              }),
            ]),
          ),
      });
      healthRuns(() =>
        Promise.reject(
          new AppError('CONFLICT', 'engines.claude.diagnostics.probeInProgress', 't1'),
        ),
      );
      mountApp('/diagnostics/health');

      await user.click(
        await screen.findByRole('button', { name: t('engines.claude.diagnostics.probeAction') }),
      );
      expect(await screen.findByRole('alert')).toHaveTextContent(
        t('engines.claude.diagnostics.probeInProgress'),
      );
    });

    it('copies a report with the last warnings of the backend, redacted — B-30, S-115', async () => {
      const user = userEvent.setup();
      const get = healthBackend({
        page: () =>
          Promise.resolve(aPage([anEntry(1, { level: 'warn', msg: 'Bearer abc.def-123 leaked' })])),
      });
      mountApp('/diagnostics/health');
      const writes = vi.spyOn(navigator.clipboard, 'writeText');

      await screen.findByText(t('diagnostics.check.gateway', { connections: 2 }));
      await user.click(screen.getByRole('button', { name: t('diagnostics.report.copy') }));

      await waitFor(() => {
        expect(writes).toHaveBeenCalled();
      });
      const text = writes.mock.calls[0]?.[0] ?? '';
      expect(text).toContain('`gateway`');
      expect(text).toContain('Bearer [REDACTED]');
      expect(text).not.toContain('abc.def-123');
      expect(get).toHaveBeenCalledWith(expect.stringMatching(/^\/diagnostics\/logs\?.*level=warn/));
      expect(await screen.findByText(t('diagnostics.report.copied'))).toBeVisible();
    });

    it('downloads the report as JSON', async () => {
      const user = userEvent.setup();
      healthBackend();
      const created = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:report');
      vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
      mountApp('/diagnostics/health');

      await screen.findByText(t('diagnostics.check.gateway', { connections: 2 }));
      await user.click(screen.getByRole('button', { name: t('diagnostics.report.download') }));

      await waitFor(() => {
        expect(created).toHaveBeenCalled();
      });
      const blob = created.mock.calls[0]?.[0] as Blob;
      expect(blob.type).toBe('application/json');
    });
  });

  describe('for somebody who does not operate — D-09', () => {
    it('shows no way to the logs, no probe, and a report with no line — S-115', async () => {
      const user = userEvent.setup();
      const get = healthBackend({
        capabilities: () => Promise.resolve(NOT_OPERATOR),
        health: () =>
          Promise.resolve(
            aReport([
              anItem('engine:claude', {
                category: 'engine',
                engine: { id: 'claude', displayName: 'Claude' },
                messageKey: 'diagnostics.check.engine',
                params: { agent: 'Claude', version: '2' },
              }),
            ]),
          ),
      });
      mountApp('/diagnostics/health');
      const writes = vi.spyOn(navigator.clipboard, 'writeText');

      await screen.findByText(t('diagnostics.check.engine', { agent: 'Claude', version: '2' }));
      await waitFor(() => {
        expect(screen.getByText(t('diagnostics.report.noLines'))).toBeVisible();
      });
      expect(screen.queryByRole('link', { name: t('diagnostics.health.seeLogs') })).toBeNull();
      expect(
        screen.queryByRole('button', { name: t('engines.claude.diagnostics.probeAction') }),
      ).toBeNull();

      await user.click(screen.getByRole('button', { name: t('diagnostics.report.copy') }));
      await waitFor(() => {
        expect(writes).toHaveBeenCalled();
      });
      expect(get.mock.calls.some(([path]) => path.startsWith('/diagnostics/logs?'))).toBe(false);
      expect(writes.mock.calls[0]?.[0]).not.toContain(t('diagnostics.report.lines'));
    });
  });

  describe('help, tooltips and accessibility — B-31, S-116', () => {
    it('has a part of the help per check, the public GET /health, pnpm doctor and the probe', async () => {
      const user = userEvent.setup();
      healthBackend();
      mountApp('/diagnostics/health');

      await theSummary();
      await user.click(screen.getByRole('button', { name: t('help.panel.open') }));
      const help = await screen.findByRole('complementary', {
        name: t('help.panel.title', { screen: t('diagnostics.health.title') }),
      });

      for (const id of [
        'process',
        'database',
        'migrations',
        'allowlist',
        'identity',
        'sessions',
        'gateway',
        'push',
        'logBuffer',
        'logLevel',
        'disk',
        'audit',
        'watchers',
        'terminals',
      ]) {
        expect(within(help).getByText(t(`diagnostics.checkHelp.${id}`))).toBeInTheDocument();
      }
      expect(within(help).getByText(t('diagnostics.help.publicBody'))).toBeInTheDocument();
      expect(within(help).getByText(t('diagnostics.help.doctorBody'))).toBeInTheDocument();
      expect(within(help).getByText(t('diagnostics.help.operatorBody'))).toBeInTheDocument();
      expect(within(help).getByText(t('engines.claude.diagnostics.probeHelp'))).toBeInTheDocument();
      expect(within(help).getByText(t('diagnostics.health.commandCheckAgain'))).toBeInTheDocument();
    });

    it('opens the help at the part of a check from its "learn more"', async () => {
      const user = userEvent.setup();
      healthBackend();
      mountApp('/diagnostics/health');

      await user.click(
        await screen.findByRole('button', {
          name: t('help.learnMore.label', { topic: t('diagnostics.checkTitle.gateway') }),
        }),
      );
      expect(await screen.findByText(t('diagnostics.checkHelp.gateway'))).toBeInTheDocument();
    });

    it('names every icon by a tooltip', async () => {
      const user = userEvent.setup();
      healthBackend();
      mountApp('/diagnostics/health');

      const name = t('diagnostics.health.checkOne', { name: t('diagnostics.checkTitle.gateway') });
      const button = await screen.findByRole('button', { name });
      expect(button).toHaveTextContent('');
      await user.hover(button);
      await waitFor(() => {
        expect(screen.getAllByRole('tooltip').map((tip) => tip.textContent)).toContain(name);
      });
    });

    it.each(['light', 'dark'] as const)(
      'has no accessibility violation in the %s theme — S-116',
      async (theme) => {
        useTheme.setState({ preference: theme, theme });
        document.documentElement.classList.toggle('dark', theme === 'dark');
        healthBackend({ health: () => Promise.resolve(everyReason()) });
        const { container } = mountApp('/diagnostics/health');

        await screen.findAllByText(t('diagnostics.reason.databaseUnreachable'));
        expect(await axe(container)).toHaveNoViolations();
        document.documentElement.classList.remove('dark');
      },
    );
  });
});
