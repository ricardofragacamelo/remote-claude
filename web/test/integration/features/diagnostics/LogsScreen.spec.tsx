import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MockInstance } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { useTheme } from '@/shared/hooks/useTheme';
import { mountApp } from '../../../support/app';
import { translator } from '../../../support/render';
import { aViewport } from '../../../support/viewport';
import {
  aFailure,
  aPage,
  anEntry,
  logsBackend,
  NOT_OPERATOR,
  operatorCapabilities,
} from '../../../support/logs';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

/** The parts of the help besides the three fixed ones, by their keys. */
const PARTS = ['clients', 'levels', 'trace', 'redaction', 'buffer', 'operator', 'browser'] as const;

/** The list of lines, once it is on screen. */
async function theList(): Promise<HTMLElement> {
  return screen.findByRole('list', { name: t('diagnostics.logs.listLabel') });
}

/** The texts put on the clipboard — after `userEvent.setup()`, which brings a clipboard of its own. */
function clipboardWrites(): MockInstance<Clipboard['writeText']> {
  return vi.spyOn(navigator.clipboard, 'writeText');
}

/** The query of the last page asked. */
function lastPageQuery(get: ReturnType<typeof logsBackend>): URLSearchParams {
  const call = get.mock.calls
    .map(([path]) => path)
    .findLast((path) => path.startsWith('/diagnostics/logs?'));
  return new URLSearchParams(call?.split('?')[1] ?? '');
}

describe('the logs screen — plan 18, F2', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    useTheme.setState({ preference: 'system', theme: 'light' });
  });

  describe('the viewer — B-17', () => {
    it('shows time, level, module, operation, message, duration and the short trace — S-58', async () => {
      logsBackend({
        page: () =>
          Promise.resolve(
            aPage([
              anEntry(1, {
                level: 'warn',
                module: 'session',
                op: 'db.query',
                msg: 'slow query',
                durationMs: 812,
                traceId: '0123456789abcdef',
              }),
            ]),
          ),
      });
      mountApp('/diagnostics/logs');

      const list = await theList();
      const row = within(list).getByRole('listitem');

      expect(within(row).getByText('slow query')).toBeVisible();
      expect(within(row).getByText(t('diagnostics.logLevel.warn'))).toBeVisible();
      expect(within(row).getByText('session')).toBeInTheDocument();
      expect(within(row).getByText('db.query')).toBeInTheDocument();
      expect(within(row).getByText(t('diagnostics.logs.duration', { ms: 812 }))).toBeVisible();
      expect(
        within(row).getByRole('button', {
          name: t('diagnostics.logs.openTrace', { traceId: '0123456789abcdef' }),
        }),
      ).toHaveTextContent('01234567');
    });

    it('opens a line into its JSON, with copy value, copy path and copy line — S-58', async () => {
      const user = userEvent.setup();
      logsBackend({
        page: () =>
          Promise.resolve(
            aPage([anEntry(1, { msg: 'opened', fields: { payload: { items: [{ name: 'x' }] } } })]),
          ),
      });
      mountApp('/diagnostics/logs');

      const clipboard = clipboardWrites();
      const list = await theList();
      await user.click(within(list).getByRole('button', { name: /opened/ }));
      const detail = await screen.findByRole('region', { name: /http\.request/ });

      expect(within(list).getByRole('button', { name: /opened/ })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      await user.click(
        within(detail).getByRole('button', {
          name: t('diagnostics.logs.copyValue', { path: 'payload.items[0].name' }),
        }),
      );
      await user.click(
        within(detail).getByRole('button', {
          name: t('diagnostics.logs.copyPath', { path: 'payload.items[0].name' }),
        }),
      );
      await user.click(
        within(detail).getByRole('button', { name: t('diagnostics.logs.copyLine') }),
      );

      expect(clipboard.mock.calls.map(([text]) => text)).toEqual([
        'x',
        'payload.items[0].name',
        expect.stringContaining('"msg":"opened"'),
      ]);
      expect(await screen.findByText(t('diagnostics.logs.copied'))).toBeVisible();

      await user.click(
        within(detail).getByRole('button', { name: t('diagnostics.logs.closeLine') }),
      );
      expect(screen.queryByRole('region', { name: /http\.request/ })).toBeNull();
    });

    it('marks what the redaction removed, explains it, and has no way to reveal it — S-60', async () => {
      const user = userEvent.setup();
      logsBackend({
        page: () =>
          Promise.resolve(
            aPage([
              anEntry(1, {
                msg: 'with a secret',
                fields: { authorization: '[REDACTED]' },
                redacted: 1,
                truncated: true,
                unparsed: true,
              }),
            ]),
          ),
      });
      mountApp('/diagnostics/logs');

      await user.click(within(await theList()).getByRole('button', { name: /with a secret/ }));
      const detail = await screen.findByRole('region', { name: /http\.request/ });

      expect(
        within(detail).getAllByText(t('diagnostics.logs.markRedacted')).length,
      ).toBeGreaterThan(0);
      expect(
        within(detail).getByText(t('diagnostics.logs.redactedCount', { count: 1 })),
      ).toBeVisible();
      const tip = within(detail).getAllByRole('button', {
        name: t('diagnostics.logs.markRedactedTip'),
      });
      expect(tip.length).toBeGreaterThan(0);
      expect(
        within(detail).getByRole('button', { name: t('diagnostics.logs.markTruncatedTip') }),
      ).toBeVisible();
      expect(
        within(detail).getByRole('button', { name: t('diagnostics.logs.markUnparsedTip') }),
      ).toBeVisible();
      expect(within(detail).queryByRole('button', { name: /reveal|show/i })).toBeNull();

      await user.hover(tip[0] as HTMLElement);
      await waitFor(() => {
        expect(screen.getAllByRole('tooltip').map((each) => each.textContent)).toContain(
          t('diagnostics.logs.markRedactedTip'),
        );
      });
      await user.click(tip[0] as HTMLElement);
      expect(
        await screen.findByRole('heading', { name: t('diagnostics.logsHelp.redactionHeading') }),
      ).toBeVisible();
    });

    it('keeps the grid while loading — S-61', async () => {
      logsBackend({ page: () => new Promise(() => undefined) });
      mountApp('/diagnostics/logs');

      expect(
        await screen.findByRole('status', { name: t('diagnostics.logs.loading') }),
      ).toBeInTheDocument();
    });

    it('says the error, translated, with its trace and "try again" — S-61', async () => {
      const user = userEvent.setup();
      const page = vi
        .fn()
        .mockRejectedValueOnce(aFailure('INVALID_INPUT', 'diagnostics.error.invalidCursor'))
        .mockResolvedValue(aPage([anEntry(1, { msg: 'back' })]));
      logsBackend({ page });
      mountApp('/diagnostics/logs');

      const alert = await screen.findByRole('alert');
      expect(within(alert).getByText(t('diagnostics.error.invalidCursor'))).toBeVisible();
      expect(
        within(alert).getByText(t('common.error.traceLabel', { traceId: 'trace-err' })),
      ).toBeVisible();

      await user.click(within(alert).getByRole('button', { name: t('common.action.retry') }));
      expect(await screen.findByText('back')).toBeVisible();
    });

    it('teaches when nothing matches: clear filters, raise the level, learn more — S-61', async () => {
      const user = userEvent.setup();
      logsBackend({ page: () => Promise.resolve(aPage([])) });
      const app = mountApp('/diagnostics/logs?level=error');

      expect(await screen.findByText(t('diagnostics.logs.emptyTitle'))).toBeVisible();
      expect(screen.getByText(t('diagnostics.logs.emptyBody'))).toBeVisible();

      await user.click(screen.getByRole('button', { name: t('diagnostics.logs.raiseLevel') }));
      expect(
        await screen.findByRole('heading', { name: t('diagnostics.logs.backendLevel') }),
      ).toBeVisible();

      const empty = screen.getByText(t('diagnostics.logs.emptyTitle')).parentElement as HTMLElement;
      await user.click(
        within(empty).getByRole('button', { name: t('diagnostics.logs.clearFilters') }),
      );
      await waitFor(() => {
        expect(app.search()).toEqual({});
      });
    });

    it('wraps long lines, and writes the time in UTC or as how long ago', async () => {
      const user = userEvent.setup();
      logsBackend({
        page: () => Promise.resolve(aPage([anEntry(1, { time: '2026-11-28T12:34:56.789Z' })])),
      });
      mountApp('/diagnostics/logs');

      const list = await theList();
      const wrap = screen.getByRole('button', { name: t('diagnostics.logs.wrap') });
      await user.click(wrap);
      expect(wrap).toHaveAttribute('aria-pressed', 'true');

      const time = screen.getByRole('combobox', { name: t('diagnostics.logs.time') });
      await user.selectOptions(time, 'utc');
      expect(within(list).getByText('12:34:56.789')).toBeVisible();
      await user.selectOptions(time, 'relative');
      expect(within(list).queryByText('12:34:56.789')).toBeNull();
    });

    it('reads older and newer lines, and keeps the list when one of them fails', async () => {
      const user = userEvent.setup();
      const page = vi
        .fn()
        .mockResolvedValueOnce(aPage([anEntry(5)], { prevCursor: 'e7.5', lastCursor: 'e7.5' }))
        .mockResolvedValueOnce(aPage([anEntry(4)], { prevCursor: 'e7.4' }))
        .mockRejectedValueOnce(aFailure('INVALID_INPUT', 'diagnostics.error.invalidCursor'))
        .mockResolvedValueOnce(aPage([anEntry(6)], { lastCursor: 'e7.6' }));
      logsBackend({ page });
      mountApp('/diagnostics/logs');

      const list = await theList();
      await user.click(screen.getByRole('button', { name: t('diagnostics.logs.older') }));
      expect(await within(list).findByText('line 4')).toBeInTheDocument();
      await user.click(screen.getByRole('button', { name: t('diagnostics.logs.older') }));
      expect(await screen.findByText(t('diagnostics.error.invalidCursor'))).toBeVisible();
      expect(within(list).getByText('line 5')).toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: t('diagnostics.logs.newer') }));
      expect(await within(list).findByText('line 6')).toBeInTheDocument();
      expect((page.mock.calls[3]?.[0] as URLSearchParams).get('after')).toBe('e7.5');
    });

    it('shows only this browser’s level to an operator the backend says no level for', async () => {
      const user = userEvent.setup();
      logsBackend({
        capabilities: () => Promise.resolve({ operator: true, operatorsConfigured: true }),
      });
      mountApp('/diagnostics/logs');

      await theList();
      await user.click(screen.getByRole('button', { name: t('diagnostics.logs.levels') }));

      expect(
        screen.getByRole('heading', { name: t('diagnostics.logs.browserLevel') }),
      ).toBeVisible();
      expect(
        screen.queryByRole('heading', { name: t('diagnostics.logs.backendLevel') }),
      ).toBeNull();
    });

    it('says the buffer is off in this installation', async () => {
      logsBackend({ page: () => Promise.resolve(aPage([], { disabled: true })) });
      mountApp('/diagnostics/logs');

      expect(await screen.findByText(t('diagnostics.logs.disabledTitle'))).toBeVisible();
      expect(screen.getByText(t('diagnostics.logs.disabledBody'))).toBeVisible();
    });

    it('says what the buffer keeps — since when, and how many left for room', async () => {
      logsBackend({
        capabilities: () =>
          Promise.resolve(
            operatorCapabilities({
              buffer: {
                enabled: true,
                bytes: 1,
                oldestAt: null,
                startedAt: '2026-11-28T09:05:00Z',
                evicted: 42,
              },
            }),
          ),
      });
      mountApp('/diagnostics/logs');

      expect(await screen.findByText(t('diagnostics.logs.evicted', { count: 42 }))).toBeVisible();
      expect(screen.getByText(/^Kept since the backend started, at /)).toBeVisible();
    });

    it('explains to somebody who does not operate, and never asks for a line — S-64', async () => {
      const get = logsBackend({ capabilities: () => Promise.resolve(NOT_OPERATOR) });
      mountApp('/diagnostics/logs');

      expect(await screen.findByText(t('diagnostics.logs.notOperatorTitle'))).toBeVisible();
      expect(screen.getByText(t('diagnostics.logs.notOperatorWhy'))).toBeVisible();
      expect(screen.getByText(t('diagnostics.logs.notOperatorAsk'))).toBeVisible();
      expect(
        screen.getByRole('heading', { name: t('diagnostics.logs.browserLevel') }),
      ).toBeVisible();
      expect(get.mock.calls.some(([path]) => path.startsWith('/diagnostics/logs'))).toBe(false);
    });

    it('says how to declare one when nobody operates', async () => {
      logsBackend({
        capabilities: () => Promise.resolve({ operator: false, operatorsConfigured: false }),
      });
      mountApp('/diagnostics/logs');

      expect(await screen.findByText(t('diagnostics.logs.noOperatorDeclared'))).toBeVisible();
    });

    it('says why the capabilities could not be read, and tries again', async () => {
      const user = userEvent.setup();
      const capabilities = vi
        .fn()
        .mockRejectedValueOnce(aFailure('INTERNAL_ERROR', 'common.error.unexpected'))
        .mockResolvedValue(NOT_OPERATOR);
      logsBackend({ capabilities });
      mountApp('/diagnostics/logs');

      await user.click(await screen.findByRole('button', { name: t('common.action.retry') }));
      expect(await screen.findByText(t('diagnostics.logs.notOperatorTitle'))).toBeVisible();
    });
  });

  describe('the filters — B-18', () => {
    it('asks the backend for the view the link names, and copies that link — S-63', async () => {
      const user = userEvent.setup();
      const get = logsBackend();
      mountApp('/diagnostics/logs?level=warn&module=session&traceId=t1&q=boom%20!health');

      await theList();
      const query = lastPageQuery(get);
      expect(Object.fromEntries(query)).toMatchObject({
        level: 'warn',
        module: 'session',
        traceId: 't1',
        q: 'boom !health',
      });

      const clipboard = clipboardWrites();
      await user.click(screen.getByRole('button', { name: t('diagnostics.logs.copyLink') }));
      const copied = new URL(clipboard.mock.calls[0]?.[0] ?? '');
      expect(copied.pathname).toBe('/diagnostics/logs');
      expect(Object.fromEntries(copied.searchParams)).toMatchObject({
        level: 'warn',
        module: 'session',
        traceId: 't1',
        q: 'boom !health',
      });
    });

    it('offers modules and operations with their counts, and narrows by them — S-65', async () => {
      const user = userEvent.setup();
      const get = logsBackend();
      const app = mountApp('/diagnostics/logs');

      const module = await screen.findByRole('combobox', { name: t('diagnostics.logs.module') });
      await within(module).findByRole('option', { name: 'session (12)' });
      await user.selectOptions(module, 'health');
      await waitFor(() => {
        expect(app.search()).toMatchObject({ module: 'health' });
      });

      const op = screen.getByRole('combobox', { name: t('diagnostics.logs.op') });
      expect(
        within(op).getByRole('option', { name: t('diagnostics.logs.engineOps') }),
      ).toBeInTheDocument();
      await user.selectOptions(op, 'engine.');
      await waitFor(() => {
        expect(app.search()).toMatchObject({ module: 'health', op: 'engine.' });
      });
      await waitFor(() => {
        expect(lastPageQuery(get).get('op')).toBe('engine.');
      });
      const facets = get.mock.calls
        .map(([path]) => path)
        .filter((path) => path.startsWith('/diagnostics/logs/facets'));
      expect(facets.every((path) => !path.includes('module=') && !path.includes('op='))).toBe(true);
    });

    it('leaves out the lines of a term with "!" — S-65', async () => {
      const user = userEvent.setup();
      const get = logsBackend();
      const app = mountApp('/diagnostics/logs');

      await user.type(
        await screen.findByRole('searchbox', { name: t('diagnostics.logs.terms') }),
        'boom !health',
      );

      await waitFor(() => {
        expect(app.search()).toMatchObject({ q: 'boom !health' });
      });
      await waitFor(() => {
        expect(lastPageQuery(get).get('q')).toBe('boom !health');
      });
    });

    it('takes the lowest level and a choice of levels', async () => {
      const user = userEvent.setup();
      const app = mountApp('/diagnostics/logs');
      logsBackend();

      await user.selectOptions(
        await screen.findByRole('combobox', { name: t('diagnostics.logs.minLevel') }),
        'warn',
      );
      const levels = screen.getByRole('group', { name: t('diagnostics.logs.onlyLevels') });
      await user.click(within(levels).getByRole('button', { name: /^error/ }));
      await user.click(within(levels).getByRole('button', { name: /^fatal/ }));
      await waitFor(() => {
        expect(app.search()).toMatchObject({ level: 'warn', levels: ['error', 'fatal'] });
      });
      await user.click(within(levels).getByRole('button', { name: /^error/ }));
      await user.click(within(levels).getByRole('button', { name: /^fatal/ }));
      await waitFor(() => {
        expect(app.search()['levels']).toBeUndefined();
      });
      await user.selectOptions(
        screen.getByRole('combobox', { name: t('diagnostics.logs.minLevel') }),
        '',
      );
      await waitFor(() => {
        expect(app.search()['level']).toBeUndefined();
      });
    });

    it('takes a period by a shortcut, and refuses one that ends before it starts', async () => {
      const user = userEvent.setup();
      logsBackend();
      const app = mountApp('/diagnostics/logs');

      await user.click(
        await screen.findByRole('button', { name: t('diagnostics.logs.periodLastHour') }),
      );
      await waitFor(() => {
        expect(typeof app.search()['from']).toBe('string');
      });
      await user.click(
        screen.getByRole('button', { name: t('diagnostics.logs.periodSinceRestart') }),
      );
      await waitFor(() => {
        expect(app.search()['from']).toBeUndefined();
      });

      const from = screen.getByLabelText(t('diagnostics.logs.from'));
      const to = screen.getByLabelText(t('diagnostics.logs.to'));
      await user.type(to, '2026-11-28T10:00');
      await user.type(from, '2026-11-28T11:00');

      expect(await screen.findByText(t('diagnostics.logs.periodInverted'))).toBeVisible();
      expect(from).toHaveAttribute('aria-invalid', 'true');
      expect(app.search()['from']).toBeUndefined();
    });

    it('shows the ids as chips that take themselves out, and clears every filter', async () => {
      const user = userEvent.setup();
      logsBackend();
      const app = mountApp('/diagnostics/logs?traceId=t1&sessionId=s1&userId=u1&level=warn');

      await user.click(
        await screen.findByRole('button', {
          name: t('diagnostics.logs.removeChip', { value: 's1' }),
        }),
      );
      await waitFor(() => {
        expect(app.search()).toMatchObject({ traceId: 't1', userId: 'u1', level: 'warn' });
      });
      expect(app.search()['sessionId']).toBeUndefined();
      expect(screen.getByText(t('diagnostics.logs.chipTrace', { value: 't1' }))).toBeVisible();

      await user.click(screen.getByRole('button', { name: t('diagnostics.logs.clearFilters') }));
      await waitFor(() => {
        expect(app.search()).toEqual({});
      });
    });

    it('keeps the filters in a sheet under md, opened by their button and by "/"', async () => {
      aViewport('phone');
      const user = userEvent.setup();
      logsBackend();
      mountApp('/diagnostics/logs');

      await theList();
      expect(screen.queryByRole('searchbox', { name: t('diagnostics.logs.terms') })).toBeNull();
      await user.keyboard('/');
      const sheet = await screen.findByRole('dialog', { name: t('diagnostics.logs.filters') });
      await waitFor(() => {
        expect(
          within(sheet).getByRole('searchbox', { name: t('diagnostics.logs.terms') }),
        ).toHaveFocus();
      });
      await user.keyboard('{Escape}');
      await user.click(screen.getByRole('button', { name: t('diagnostics.logs.filters') }));
      expect(
        await screen.findByRole('dialog', { name: t('diagnostics.logs.filters') }),
      ).toBeVisible();
    });

    it('opens a line in the whole screen under md', async () => {
      aViewport('phone');
      const user = userEvent.setup();
      logsBackend();
      mountApp('/diagnostics/logs');

      await user.click(within(await theList()).getByRole('button', { name: /line 1/ }));
      const sheet = await screen.findByRole('dialog', { name: /http\.request/ });
      await user.click(
        within(sheet).getByRole('button', { name: t('diagnostics.logs.closeLine') }),
      );
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });

      await user.click(within(await theList()).getByRole('button', { name: /line 2/ }));
      const opened = await screen.findByRole('dialog', { name: /http\.request/ });
      expect(within(opened).getByRole('heading', { name: /http\.request/ })).toHaveFocus();
      await user.keyboard('{Escape}');
      await waitFor(() => {
        expect(screen.queryByRole('dialog')).toBeNull();
      });
      expect(within(await theList()).getByRole('button', { name: /line 2/ })).toHaveFocus();
    });
  });

  describe('help, keyboard and accessibility — B-23', () => {
    it.each(['en', 'pt-BR'] as const)(
      'has every part of its help, in %s — S-80',
      async (locale) => {
        const tr = translator(locale);
        const user = userEvent.setup();
        logsBackend();
        mountApp('/diagnostics/logs', locale);

        await user.click(await screen.findByRole('button', { name: tr('help.panel.open') }));
        const help = await screen.findByRole('complementary', {
          name: tr('help.panel.title', { screen: tr('diagnostics.logs.title') }),
        });

        for (const part of ['what', 'states', 'notRecorded']) {
          expect(within(help).getByText(tr(`diagnostics.logsHelp.${part}`))).toBeVisible();
        }
        for (const part of PARTS) {
          expect(
            within(help).getByRole('heading', { name: tr(`diagnostics.logsHelp.${part}Heading`) }),
          ).toBeVisible();
        }
        const shortcuts = within(help.querySelector('#help-shortcuts') as HTMLElement);
        expect(shortcuts.getByText(tr('diagnostics.logsCommand.focusSearch'))).toBeVisible();
        expect(shortcuts.getByText(tr('diagnostics.logsCommand.follow'))).toBeVisible();
        expect(shortcuts.getByText(tr('diagnostics.logsCommand.closeTrace'))).toBeVisible();
      },
    );

    it('gives every icon control a name, and that name as its tooltip — S-80', async () => {
      const user = userEvent.setup();
      logsBackend();
      mountApp('/diagnostics/logs');

      await theList();
      for (const name of [
        t('diagnostics.logs.copyVisible'),
        t('diagnostics.logs.copyLink'),
        t('diagnostics.logs.wrap'),
        t('diagnostics.logs.levels'),
      ]) {
        const button = screen.getByRole('button', { name });
        expect(button).toHaveTextContent('');
        await user.hover(button);
        await waitFor(() => {
          expect(screen.getAllByRole('tooltip').map((tip) => tip.textContent)).toContain(name);
        });
        await user.unhover(button);
      }
    });

    it('focuses the search with "/", follows with "F", walks with the arrows and opens with Enter — S-82', async () => {
      const user = userEvent.setup();
      logsBackend({ page: () => Promise.resolve(aPage([anEntry(1), anEntry(2), anEntry(3)])) });
      mountApp('/diagnostics/logs');

      const list = await theList();
      await user.keyboard('/');
      expect(screen.getByRole('searchbox', { name: t('diagnostics.logs.terms') })).toHaveFocus();

      within(list)
        .getByRole('button', { name: /line 1/ })
        .focus();
      await user.keyboard('{ArrowDown}');
      expect(within(list).getByRole('button', { name: /line 2/ })).toHaveFocus();
      await user.keyboard('{ArrowDown}{ArrowDown}');
      expect(within(list).getByRole('button', { name: /line 3/ })).toHaveFocus();
      await user.keyboard('{ArrowUp}');
      expect(within(list).getByRole('button', { name: /line 2/ })).toHaveFocus();

      await user.keyboard('{Enter}');
      expect(within(list).getByRole('button', { name: /line 2/ })).toHaveAttribute(
        'aria-expanded',
        'true',
      );
      await user.keyboard('{Enter}');
      expect(within(list).getByRole('button', { name: /line 2/ })).toHaveAttribute(
        'aria-expanded',
        'false',
      );

      await user.keyboard('f');
      expect(screen.getByRole('button', { name: t('diagnostics.logs.follow') })).toHaveAttribute(
        'aria-pressed',
        'true',
      );
      await user.keyboard('f');
      expect(screen.getByRole('button', { name: t('diagnostics.logs.follow') })).toHaveAttribute(
        'aria-pressed',
        'false',
      );
    });

    it.each(['light', 'dark'] as const)(
      'has no accessibility violation in the %s theme, with a trace open — S-83',
      async (theme) => {
        useTheme.setState({ preference: theme, theme });
        document.documentElement.classList.toggle('dark', theme === 'dark');
        const user = userEvent.setup();
        logsBackend({
          page: () =>
            Promise.resolve(
              aPage([
                anEntry(1, { traceId: 'trace-1', fields: { token: '[REDACTED]' }, redacted: 1 }),
              ]),
            ),
          trace: (traceId) =>
            Promise.resolve({ traceId, entries: [anEntry(1, { traceId })], pairs: [] }),
        });
        const { container } = mountApp('/diagnostics/logs');

        const list = await theList();
        await user.click(within(list).getByRole('button', { name: /line 1/ }));
        expect(await axe(container)).toHaveNoViolations();

        await user.click(
          within(list).getByRole('button', {
            name: t('diagnostics.logs.openTrace', { traceId: 'trace-1' }),
          }),
        );
        const drawer = await screen.findByRole('dialog', { name: t('diagnostics.trace.title') });
        await within(drawer).findByText(t('diagnostics.trace.layerEdge'));
        expect(await axe(document.body)).toHaveNoViolations();
        document.documentElement.classList.remove('dark');
      },
    );
  });
});
