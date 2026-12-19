import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowSchedule } from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { renderRouted, translator } from '../../../support/render';
import { FieldHarness, aField, aFieldContext, changes } from '../../../support/workflow-fields';

const t = translator('en');

const ENTRIES = [
  { label: 'CI', origin: 'https://ci.example.com', pathPrefix: '/hooks/', headers: ['X-Token'] },
  { label: 'Chat', origin: 'http://127.0.0.1:9000', pathPrefix: '/in/', headers: [] },
];

/** The two reads a delivery field makes — answered, refused or never. */
function backend({
  webhooks = Promise.resolve({ entries: ENTRIES }) as Promise<unknown>,
  mail = Promise.resolve({
    configured: true,
    address: 'me@example.com',
    lastTestAt: null,
  }) as Promise<unknown>,
} = {}) {
  return vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path === '/webhooks/allowlist') return webhooks as never;
    if (path === '/mail/status') return mail as never;
    return Promise.reject(new Error(`unexpected ${path}`)) as never;
  });
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the address of a webhook.call — plan 37, B-16, D-26, S-116', () => {
  const url = aField('url', 'webhook', { required: true });
  const input = () => screen.getByRole('combobox', { name: t('workflowField.url.label') });

  it('suggests the webhooks the person may call, and starts an address from one', async () => {
    backend();
    const user = userEvent.setup();
    const onChange = changes();
    renderRouted(<FieldHarness field={url} onChange={onChange} />);

    const start = await screen.findByRole('button', {
      name: t('workflowEditor.webhook.use', { label: 'CI' }),
    });
    expect(start).toHaveAttribute(
      'title',
      t('workflowEditor.webhook.useTip', { origin: 'https://ci.example.com', prefix: '/hooks/' }),
    );
    const options = [...document.querySelectorAll('datalist option')].map((o) =>
      o.getAttribute('value'),
    );
    expect(options).toEqual(['https://ci.example.com/hooks/', 'http://127.0.0.1:9000/in/']);

    await user.click(start);
    expect(onChange).toHaveBeenLastCalledWith('https://ci.example.com/hooks/');
    expect(input()).toHaveValue('https://ci.example.com/hooks/');
    expect(screen.getByText(t('workflowEditor.webhook.inside', { label: 'CI' }))).toBeVisible();
  });

  it('writes what is typed, trimmed, and refuses an empty address — the field is required', async () => {
    backend();
    const user = userEvent.setup();
    const onChange = changes();
    renderRouted(
      <FieldHarness field={url} initial="https://other.example.com/x" onChange={onChange} />,
    );
    await screen.findByRole('button', { name: t('workflowEditor.webhook.use', { label: 'CI' }) });
    expect(screen.queryByText(/Inside/)).not.toBeInTheDocument();

    await user.clear(input());
    await user.type(input(), '  http://127.0.0.1:9000/in/deploy  ');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('http://127.0.0.1:9000/in/deploy');
    expect(screen.getByText(t('workflowEditor.webhook.inside', { label: 'Chat' }))).toBeVisible();

    await user.clear(input());
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('http://127.0.0.1:9000/in/deploy');
    expect(
      screen.getByText(t('workflowEditor.form.required', { field: t('workflowField.url.label') })),
    ).toBeVisible();
  });

  it('shows the validator’s webhookNotAllowed under the field', async () => {
    backend();
    const problem = t('workflow.error.webhookNotAllowed', { url: 'https://evil.example.com/' });
    renderRouted(
      <FieldHarness
        field={url}
        initial="https://evil.example.com/"
        context={aFieldContext({ issuesAt: (path) => (path === 'url' ? [problem] : []) })}
        onChange={changes()}
      />,
    );
    expect(await screen.findByText(problem)).toBeVisible();
  });

  it('says there is none for the person, and where to see the webhooks', async () => {
    backend({ webhooks: Promise.resolve({ entries: [] }) });
    renderRouted(<FieldHarness field={url} onChange={changes()} />);
    expect(
      await screen.findByText(t('workflowEditor.webhook.none'), { exact: false }),
    ).toBeVisible();
    expect(screen.getByRole('link', { name: t('workflowEditor.webhook.see') })).toHaveAttribute(
      'href',
      '/settings/webhooks',
    );
  });

  it('says the list is being read, and why it could not be', async () => {
    backend({ webhooks: new Promise(() => undefined) });
    const { unmount } = renderRouted(<FieldHarness field={url} onChange={changes()} />);
    expect(await screen.findByText(t('workflowEditor.webhook.loading'))).toBeVisible();
    unmount();
    vi.restoreAllMocks();

    backend({
      webhooks: Promise.reject(
        new AppError('SERVICE_UNAVAILABLE', 'common.error.unexpected', 'tr'),
      ),
    });
    renderRouted(<FieldHarness field={url} onChange={changes()} />);
    expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.unexpected'));
  });
});

describe('the recipient of an email.send — plan 37, B-16, D-07, S-116', () => {
  const to = aField('to', 'recipient');
  const select = () => screen.getByRole('combobox', { name: t('workflowField.to.label') });

  it('shows the default — me, with the verified address — and offers that address written out', async () => {
    backend();
    const user = userEvent.setup();
    const onChange = changes();
    renderRouted(<FieldHarness field={to} onChange={onChange} />);

    expect(
      await screen.findByRole('option', {
        name: t('workflowEditor.recipient.me', { address: 'me@example.com' }),
      }),
    ).toBeInTheDocument();
    expect(select()).toHaveValue('');
    await user.selectOptions(
      select(),
      t('workflowEditor.recipient.written', { address: 'me@example.com' }),
    );
    expect(onChange).toHaveBeenLastCalledWith('me@example.com');
    await user.selectOptions(
      select(),
      t('workflowEditor.recipient.me', { address: 'me@example.com' }),
    );
    expect(onChange).toHaveBeenLastCalledWith(undefined);
    expect(screen.getByRole('link', { name: t('workflowEditor.recipient.see') })).toHaveAttribute(
      'href',
      '/settings/mail',
    );
    expect(screen.getByText(t('workflowEditor.recipient.only'), { exact: false })).toBeVisible();
  });

  it('reads `me` as the default, and keeps an address that is not theirs, marked', async () => {
    backend();
    const { unmount } = renderRouted(<FieldHarness field={to} initial="me" onChange={changes()} />);
    await screen.findByRole('option', {
      name: t('workflowEditor.recipient.me', { address: 'me@example.com' }),
    });
    expect(select()).toHaveValue('');
    unmount();

    renderRouted(<FieldHarness field={to} initial="boss@example.com" onChange={changes()} />);
    expect(
      await screen.findByRole('option', {
        name: t('workflowEditor.recipient.other', { to: 'boss@example.com' }),
      }),
    ).toBeInTheDocument();
    expect(select()).toHaveValue('boss@example.com');
  });

  it('shows the verified address once when it is the one written', async () => {
    backend();
    renderRouted(<FieldHarness field={to} initial="me@example.com" onChange={changes()} />);
    const written = await screen.findAllByRole('option', {
      name: t('workflowEditor.recipient.written', { address: 'me@example.com' }),
    });
    expect(written).toHaveLength(1);
    expect(select()).toHaveValue('me@example.com');
  });

  it('says "me" without an address while the server has none', async () => {
    backend({ mail: Promise.resolve({ configured: false, address: null, lastTestAt: null }) });
    renderRouted(<FieldHarness field={to} onChange={changes()} />);
    expect(
      await screen.findByRole('option', { name: t('workflowEditor.recipient.meUnknown') }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole('option')).toHaveLength(1);
  });
});

describe('the next time of a schedule, beside its reading — plan 37, B-16, D-22, S-116', () => {
  const cron = aField('cron', 'cron');
  const active = (overrides: Partial<WorkflowSchedule> = {}): WorkflowSchedule => ({
    cron: '0 9 * * *',
    timezone: 'UTC',
    nextFireAt: '2099-01-02T09:00:00.000Z',
    lastFiredAt: null,
    missed: [],
    ...overrides,
  });

  it('says when the active version runs next, as the backend computed it', async () => {
    renderRouted(
      <FieldHarness
        field={cron}
        initial="0 9 * * *"
        context={aFieldContext({ schedule: active() })}
        onChange={changes()}
      />,
    );
    const next = await screen.findByTestId('schedule-next');
    expect(next).toHaveTextContent(/Next run: /);
    expect(next.querySelector('time')).toHaveAttribute('datetime', '2099-01-02T09:00:00.000Z');
    expect(screen.queryByText(t('workflowEditor.cron.otherActive'))).not.toBeInTheDocument();
  });

  it('says the text is another schedule than the active one, and nothing while none is active', async () => {
    const { unmount } = renderRouted(
      <FieldHarness
        field={cron}
        initial="*/15 * * * *"
        context={aFieldContext({ schedule: active() })}
        onChange={changes()}
      />,
    );
    expect(await screen.findByText(t('workflowEditor.cron.otherActive'))).toBeVisible();
    expect(screen.queryByTestId('schedule-next')).not.toBeInTheDocument();
    unmount();

    renderRouted(<FieldHarness field={cron} initial="0 9 * * *" onChange={changes()} />);
    await screen.findByRole('combobox', { name: t('workflowField.cron.label') });
    expect(screen.queryByTestId('schedule-next')).not.toBeInTheDocument();
    expect(screen.queryByText(t('workflowEditor.cron.otherActive'))).not.toBeInTheDocument();
  });

  it('says nothing is scheduled while the workflows are paused', async () => {
    renderRouted(
      <FieldHarness
        field={cron}
        initial="0 9 * * *"
        context={aFieldContext({ schedule: active({ nextFireAt: null }) })}
        onChange={changes()}
      />,
    );
    expect(await screen.findByText(t('workflow.schedule.paused'))).toBeVisible();
  });

  it('shows the validator’s scheduleInvalid and scheduleTooFrequent in the field — S-99', async () => {
    const invalid = t('workflow.error.scheduleInvalid', { field: 'cron', reason: 'syntax' });
    const often = t('workflow.error.scheduleTooFrequent', { perHour: 60, limit: 10 });
    renderRouted(
      <FieldHarness
        field={cron}
        initial="* * * * *"
        context={aFieldContext({ issuesAt: (path) => (path === 'cron' ? [invalid, often] : []) })}
        onChange={changes()}
      />,
    );
    expect(await screen.findByText(invalid)).toBeVisible();
    expect(screen.getByText(often)).toBeVisible();
  });
});
