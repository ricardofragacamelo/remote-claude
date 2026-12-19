import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowRunError } from '@remote-claude/contracts';

import { RunPanel } from '@/features/workflow';
import type { Locale } from '@/shared/i18n';
import { render, translator } from '../../../support/render';
import { aRun, aRunsBackend, aRunStep, aStepError } from '../../../support/workflow-runs';

const RUN = 'run-1';

vi.mock('@/features/auth', async (original) => ({
  ...(await original<typeof import('@/features/auth')>()),
  useAuth: () => ({ isAuthenticated: true }),
}));

afterEach(() => {
  vi.restoreAllMocks();
});

/** A run whose `send` step could not deliver, with [params], opened on its errors. */
async function mount(params: Record<string, unknown>, locale: Locale = 'en') {
  const error: WorkflowRunError = aStepError({
    kind: 'deliveryFailed',
    messageKey: 'workflow.runError.deliveryFailed',
    params,
    remediations: ['retry', 'ignoreAndContinue'],
  });
  const backend = aRunsBackend({
    open: {
      [RUN]: aRun(RUN, {
        status: 'failed',
        steps: [aRunStep(1, { step: 'send', status: 'failed', error })],
      }),
    },
  });
  render(<RunPanel runId={RUN} onWatchSession={vi.fn()} />, locale);
  await screen.findByRole('tablist');
  const t = translator(locale);
  await userEvent.setup().click(screen.getByRole('tab', { name: t('workflow.panel.errors') }));
  return { backend, errors: screen.getByRole('tabpanel'), t };
}

describe('a failed delivery in the run panel — plan 37, B-16, S-98', () => {
  it('says the channel and the outcome, and offers retry and ignore as buttons', async () => {
    const { backend, errors, t } = await mount({ channel: 'mail', outcome: 'refused' });

    expect(
      within(errors).getByText(
        t('workflow.panel.errorAt', {
          step: 'send',
          message: t('workflow.runError.deliveryFailed'),
        }),
      ),
    ).toBeVisible();
    expect(within(errors).getByTestId('delivery-failure')).toHaveTextContent(
      t('workflow.delivery.via', {
        channel: t('workflow.delivery.mail'),
        outcome: t('workflow.deliveryOutcome.refused'),
      }),
    );
    const retry = within(errors).getByRole('button', { name: t('workflow.remediation.retry') });
    const ignore = within(errors).getByRole('button', {
      name: t('workflow.remediation.ignoreAndContinue'),
    });

    await userEvent.setup().click(ignore);
    await waitFor(() => {
      expect(backend.posts).toEqual([
        {
          path: `/workflow-runs/${RUN}/remediations`,
          body: { error: 1, action: 'ignoreAndContinue' },
        },
      ]);
    });
    expect(retry).toBeInTheDocument();
  });

  it('says the status a webhook answered, in pt-BR', async () => {
    const { errors, t } = await mount(
      { channel: 'webhook', outcome: 'status', status: 503 },
      'pt-BR',
    );
    expect(within(errors).getByTestId('delivery-failure')).toHaveTextContent(
      t('workflow.delivery.via', {
        channel: t('workflow.delivery.webhook'),
        outcome: t('workflow.deliveryOutcome.status', { status: 503 }),
      }),
    );
    expect(
      within(errors).getByRole('button', { name: t('workflow.remediation.ignoreAndContinue') }),
    ).toBeVisible();
  });

  it('says a channel it does not know generically, and nothing for a notify', async () => {
    const first = await mount({ channel: 'pigeon', outcome: 'lost' });
    expect(within(first.errors).getByTestId('delivery-failure')).toHaveTextContent(
      first.t('workflow.delivery.via', {
        channel: first.t('workflow.delivery.channel'),
        outcome: first.t('workflow.deliveryOutcome.other', { outcome: 'lost' }),
      }),
    );
  });

  it('draws no channel line for the deliveryFailed of a notify', async () => {
    const { errors } = await mount({ channels: 'push,center' });
    expect(within(errors).queryByTestId('delivery-failure')).not.toBeInTheDocument();
  });
});
