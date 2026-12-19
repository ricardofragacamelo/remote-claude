import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { MailSection, WebhooksSection } from '@/features/delivery';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import type { Locale } from '@/shared/i18n';
import { formatMoment } from '@/shared/lib/moment';
import { renderRouted, translator } from '../../../support/render';
import { aViewport } from '../../../support/viewport';

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const ON = { configured: true, address: 'me@example.com', lastTestAt: '2026-12-18T10:00:00.000Z' };

/** `GET` answered by path; a path not given never answers. */
function gets(answers: Record<string, () => Promise<unknown>>) {
  return vi
    .spyOn(api, 'get')
    .mockImplementation(
      (path: string) => (answers[path]?.() ?? new Promise(() => undefined)) as never,
    );
}

/** `POST /mail/test` answered by [answer]. */
function testMail(answer: () => Promise<unknown>) {
  return vi.spyOn(api, 'post').mockImplementation(() => answer() as never);
}

const refusal = (code: string, messageKey: string, params: Record<string, unknown> = {}) =>
  new AppError(code, messageKey, 'trace-1', params);

describe('Settings › Email — plan 37, B-15', () => {
  it.each<[Locale]>([['en'], ['pt-BR']])(
    'shows the address in use, the only destination, and the last test, in %s — S-93',
    async (locale) => {
      const t = translator(locale);
      gets({ '/mail/status': () => Promise.resolve(ON) });
      const view = renderRouted(<MailSection />, locale);

      expect(await screen.findByText('me@example.com')).toBeVisible();
      expect(screen.getByText(t('mail.settings.on'))).toBeVisible();
      expect(screen.getByText(t('mail.settings.onHelp'))).toBeVisible();
      expect(screen.getByText(t('mail.settings.onlyDestination'))).toBeVisible();
      expect(screen.getByText(formatMoment(ON.lastTestAt, locale))).toBeVisible();
      expect(
        screen.getByRole('button', {
          name: t('mail.settings.about', { item: t('mail.settings.addressLabel') }),
        }),
      ).toBeInTheDocument();
      expect(await axe(view.container)).toHaveNoViolations();
    },
  );

  it('says mail is off, what is missing, and leads to the variables that set it — S-93', async () => {
    const t = translator('en');
    gets({
      '/mail/status': () => Promise.resolve({ configured: false, address: null, lastTestAt: null }),
    });
    renderRouted(<MailSection />);

    expect(await screen.findByText(t('mail.settings.off'))).toBeVisible();
    expect(screen.getByText(t('mail.settings.missingServer'))).toBeVisible();
    expect(screen.getByText(t('mail.settings.noAddress'))).toBeVisible();
    expect(screen.getByText(t('mail.settings.missingAddress'))).toBeVisible();
    expect(screen.getByText(t('mail.settings.neverTested'))).toBeVisible();
    expect(screen.getByRole('link', { name: t('mail.settings.openVariables') })).toHaveAttribute(
      'href',
      '/settings/environment?group=emailAndWebhooks',
    );
  });

  it('says it is reading, and why it could not, with a retry', async () => {
    const t = translator('en');
    let fail = true;
    const get = gets({
      '/mail/status': () =>
        fail
          ? Promise.reject(refusal('INTERNAL_ERROR', 'common.error.unexpected'))
          : Promise.resolve(ON),
    });
    renderRouted(<MailSection />);
    expect(await screen.findByText(t('common.error.unexpected'))).toBeVisible();
    fail = false;
    await userEvent.setup().click(screen.getByRole('button', { name: t('common.action.retry') }));
    expect(await screen.findByText('me@example.com')).toBeVisible();
    expect(get).toHaveBeenCalledTimes(2);
  });

  it('sends the test, says the server took it, and holds the button thirty seconds — S-94', async () => {
    const t = translator('en');
    const get = gets({ '/mail/status': () => Promise.resolve(ON) });
    const post = testMail(() => Promise.resolve(undefined));
    const user = userEvent.setup();
    renderRouted(<MailSection />);

    await user.click(await screen.findByRole('button', { name: t('mail.settings.testSend') }));
    expect(post).toHaveBeenCalledWith('/mail/test', {});
    expect(await screen.findByRole('status')).toHaveTextContent(
      t('mail.settings.testSent', { address: 'me@example.com' }),
    );
    expect(
      screen.getByRole('button', { name: t('mail.settings.testWait', { seconds: 30 }) }),
    ).toBeDisabled();
    // The date of the last test changed: the status is read again.
    await waitFor(() => {
      expect(get.mock.calls.filter(([path]) => path === '/mail/status').length).toBeGreaterThan(1);
    });
  });

  it('keeps the button off with the wait a 429 asks, and lets it go when the wait ends — S-94', async () => {
    const t = translator('en');
    gets({ '/mail/status': () => Promise.resolve(ON) });
    testMail(() =>
      Promise.reject(
        refusal('RATE_LIMITED', 'common.error.rateLimited', {
          scope: 'testMail',
          retryAfterSeconds: 2,
        }),
      ),
    );
    const user = userEvent.setup();
    renderRouted(<MailSection />);
    await user.click(await screen.findByRole('button', { name: t('mail.settings.testSend') }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      t('mail.settings.testRateLimited', { seconds: 2 }),
    );
    expect(
      screen.getByRole('button', { name: t('mail.settings.testWait', { seconds: 2 }) }),
    ).toBeDisabled();
    await waitFor(
      () => {
        expect(screen.getByRole('button', { name: t('mail.settings.testSend') })).toBeEnabled();
      },
      { timeout: 4_000 },
    );
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it.each([
    ['409', refusal('MAIL_NO_ADDRESS', 'mail.error.noAddress')],
    ['503', refusal('SERVICE_UNAVAILABLE', 'mail.error.notConfigured', { retryAfterSeconds: 60 })],
  ])(
    'says the %s in the backend’s words, and lets the person try again at once',
    async (_status, error) => {
      const t = translator('en');
      gets({ '/mail/status': () => Promise.resolve(ON) });
      testMail(() => Promise.reject(error));
      const user = userEvent.setup();
      renderRouted(<MailSection />);
      await user.click(await screen.findByRole('button', { name: t('mail.settings.testSend') }));

      expect(await screen.findByRole('alert')).toHaveTextContent(t(error.messageKey, error.params));
      expect(screen.getByRole('button', { name: t('mail.settings.testSend') })).toBeEnabled();
    },
  );

  it('says it is sending, and asks once for two presses', async () => {
    const t = translator('en');
    gets({ '/mail/status': () => Promise.resolve(ON) });
    let release: () => void = () => undefined;
    const post = testMail(
      () =>
        new Promise<void>((resolve) => {
          release = resolve;
        }),
    );
    const user = userEvent.setup();
    renderRouted(<MailSection />);
    const send = await screen.findByRole('button', { name: t('mail.settings.testSend') });
    await user.click(send);
    expect(screen.getByRole('button', { name: t('mail.settings.testSending') })).toBeDisabled();
    send.removeAttribute('disabled');
    await user.click(send);
    expect(post).toHaveBeenCalledTimes(1);
    act(() => {
      release();
    });
    expect(await screen.findByRole('status')).toBeVisible();
  });

  it('opens its help', async () => {
    const t = translator('en');
    gets({ '/mail/status': () => Promise.resolve(ON) });
    renderRouted(<MailSection />);
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: t('mail.settings.helpOpen') }));
    const help = await screen.findByRole('dialog');
    expect(within(help).getByText(t('mail.help.what'))).toBeVisible();
  });
});

describe('Settings › Webhooks — plan 37, B-15', () => {
  const ENTRIES = [
    {
      label: 'CI',
      origin: 'https://ci.example.com',
      pathPrefix: '/hooks/',
      headers: ['X-Token', 'X-Team'],
    },
    { label: 'Chat', origin: 'http://127.0.0.1:9000', pathPrefix: '/in/', headers: [] },
  ];

  it('lists name, origin, prefix and the names of the headers — never a value — and passes axe — S-95', async () => {
    const t = translator('en');
    gets({ '/webhooks/allowlist': () => Promise.resolve({ entries: ENTRIES }) });
    const view = renderRouted(<WebhooksSection />);

    const list = await screen.findByRole('list', { name: t('webhook.settings.caption') });
    const entries = within(list).getAllByTestId('webhook-entry');
    expect(entries).toHaveLength(2);
    const [ci, chat] = entries as [HTMLElement, HTMLElement];
    expect(within(ci).getByText('CI')).toBeVisible();
    expect(within(ci).getByText('https://ci.example.com')).toBeVisible();
    expect(within(ci).getByText('/hooks/')).toBeVisible();
    expect(within(ci).getByText('X-Token')).toBeVisible();
    expect(within(ci).getByText('X-Team')).toBeVisible();
    expect(within(chat).getByText(t('webhook.settings.noHeaders'))).toBeVisible();
    expect(screen.getByText(t('webhook.settings.source'))).toBeVisible();
    expect(screen.getByText(t('webhook.settings.readOnly'))).toBeVisible();
    expect(screen.getByText(t('webhook.settings.count', { count: 2 }))).toBeVisible();
    expect(view.container).not.toHaveTextContent(/private/i);
    expect(await axe(view.container)).toHaveNoViolations();
  });

  it('says there is none for the person, and who adds one — S-95', async () => {
    const t = translator('pt-BR');
    gets({ '/webhooks/allowlist': () => Promise.resolve({ entries: [] }) });
    renderRouted(<WebhooksSection />, 'pt-BR');
    expect(await screen.findByText(t('webhook.settings.empty'))).toBeVisible();
    expect(screen.getByText(t('webhook.settings.emptyHelp'))).toBeVisible();
  });

  it('says it is reading, and why it could not', async () => {
    const t = translator('en');
    let refuse: (error: AppError) => void = () => undefined;
    gets({
      '/webhooks/allowlist': () =>
        new Promise((_resolve, reject) => {
          refuse = reject;
        }),
    });
    renderRouted(<WebhooksSection />);
    expect(await screen.findByLabelText(t('webhook.settings.loading'))).toBeInTheDocument();
    act(() => {
      refuse(refusal('INTERNAL_ERROR', 'common.error.unexpected'));
    });
    expect(await screen.findByText(t('common.error.unexpected'))).toBeVisible();

    vi.restoreAllMocks();
    gets({ '/webhooks/allowlist': () => Promise.resolve({ entries: ENTRIES }) });
    await userEvent.setup().click(screen.getByRole('button', { name: t('common.action.retry') }));
    expect(await screen.findAllByTestId('webhook-entry')).toHaveLength(2);
  });

  it('opens its help from the bottom on a phone', async () => {
    const t = translator('en');
    aViewport('phone');
    gets({ '/webhooks/allowlist': () => Promise.resolve({ entries: [] }) });
    renderRouted(<WebhooksSection />);
    await userEvent
      .setup()
      .click(await screen.findByRole('button', { name: t('mail.settings.helpOpen') }));
    const help = await screen.findByRole('dialog');
    expect(within(help).getByText(t('webhook.help.what'))).toBeVisible();
  });
});
