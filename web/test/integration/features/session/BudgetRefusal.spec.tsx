import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { forgetLiveSessions, SessionScreen } from '@/features/session';
import { useEditAndResend } from '@/features/session/hooks/useEditAndResend';
import { agentPanelStore, forgetAgentPanel } from '@/features/session/store/agent-panel.store';
import { forgetFolderTabs } from '@/features/workbench';
import { aHistoryPage } from '../../../support/history';
import { aLiveSocket, hubEvent } from '../../../support/live-socket';
import type { LiveSocket } from '../../../support/live-socket';
import { renderRouted, translator } from '../../../support/render';
import { aCommandMenu, aRefusal, routeApi, SESSION } from '../../../support/session-tools';
import { typeIn } from '../../../support/workbench';
import { CAPABILITIES } from '../../../support/engines';

const t = translator('en');
const A = '/srv/projects/app';
const CONVERSATION = 'conv-1';
const RESETS_AT = '2026-09-27T03:00:00.000Z';
const PARAMS = {
  budgetId: 'bud_1',
  scope: 'folder',
  folder: A,
  period: 'day',
  unit: 'usd',
  limit: '10.00',
  spent: '10.40',
  resetsAt: RESETS_AT,
  retryAfterSeconds: 3600,
};

let live: LiveSocket;

beforeEach(() => {
  forgetLiveSessions();
  live = aLiveSocket();
});

afterEach(() => {
  live.close();
  forgetAgentPanel(null);
  forgetFolderTabs();
  vi.restoreAllMocks();
});

function Hosted(): React.JSX.Element {
  const edit = useEditAndResend(A, SESSION);
  return <SessionScreen sessionId={SESSION} folder={A} edit={edit} />;
}

/** The session open in its panel, inside a router — the refusal leads to another screen. */
function opened(): ReturnType<typeof renderRouted> {
  routeApi({
    [`/sessions/${SESSION}/models`]: [{ current: 'opus', models: [] }],
    [`/sessions/${SESSION}/mcp-servers`]: [{ servers: [] }],
    [`/sessions/${SESSION}/commands`]: [aCommandMenu()],
    [`/transcripts/claude/${CONVERSATION}/messages`]: [aHistoryPage([])],
  });
  agentPanelStore(A).getState().show('session', SESSION);
  const mounted = renderRouted(<Hosted />);
  live.connect();
  live.receive(
    hubEvent(SESSION, 'session.started', 1, {
      sessionId: SESSION,
      conversation: { engine: 'claude', id: CONVERSATION },
      workspacePath: A,
      model: 'opus',
      permissionMode: 'ask',
      capabilities: CAPABILITIES,
    }),
  );
  return mounted;
}

/** Sends a prompt, and the server refuses it with `code`. */
async function refused(code: string, messageKey: string, params: Record<string, unknown>) {
  const user = userEvent.setup();
  await typeIn(user, await screen.findByLabelText(t('composer.box.label')), 'do the work');
  await user.keyboard('{Enter}');
  live.receive(aRefusal(String(live.lastSent('session.prompt')?.['id']), code, messageKey, params));
  return { user, alert: await screen.findByRole('alert') };
}

describe('a prompt refused by a budget, in the composer — plan 16, B-27, S-111', () => {
  it('says which budget, how much of what, until when in local time — and leads to the budgets', async () => {
    const mounted = opened();
    const { user, alert } = await refused(
      'USAGE_BUDGET_EXCEEDED',
      'usage.error.budgetExceeded',
      PARAMS,
    );

    const local = new Intl.DateTimeFormat('en', { dateStyle: 'medium', timeStyle: 'short' }).format(
      Date.parse(RESETS_AT),
    );
    expect(alert).toHaveTextContent(
      t('usage.budget.refusal', {
        budget: `Daily budget for ${A}`,
        spent: '$10.40',
        limit: '$10.00',
        resetsAt: local,
      }),
    );
    expect(alert).toHaveTextContent(
      t('common.error.traceLabel', { traceId: 'trace-USAGE_BUDGET_EXCEEDED' }),
    );

    const link = within(alert).getByRole('link', { name: t('usage.budget.refusalLink') });
    expect(link.getAttribute('href')).toContain('/usage');
    expect(link.getAttribute('href')).toContain('tab=budgets');
    await user.click(link);
    await waitFor(() => {
      expect(mounted.path()).toBe('/usage');
    });
    expect(mounted.search()).toMatchObject({ tab: 'budgets' });
  });

  it('says a refusal of a shape it does not know by its plain message, with the way to the budgets', async () => {
    opened();
    const { alert } = await refused('USAGE_BUDGET_EXCEEDED', 'usage.error.budgetExceeded', {
      spent: '1',
    });

    expect(alert).toHaveTextContent(t('usage.error.budgetExceeded', { spent: '1' }));
    expect(within(alert).getByRole('link', { name: t('usage.budget.refusalLink') })).toBeVisible();
  });

  it('says a budget that could not be checked by its own message, with no link', async () => {
    opened();
    const { alert } = await refused('SERVICE_UNAVAILABLE', 'usage.error.admissionUnavailable', {});

    expect(alert).toHaveTextContent(t('usage.error.admissionUnavailable'));
    expect(within(alert).queryByRole('link')).toBeNull();
  });
});
