import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { useAuthStore } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { commandRegistry, executeCommand } from '@/features/commands';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { mountApp } from '../../../support/app';
import { translator } from '../../../support/render';
import {
  aBudget,
  aBudgetStatus,
  anEmptySummary,
  aStanding,
  budgetsBackend,
  callsTo,
  usageBackend,
} from '../../../support/usage';

const t = translator('en');
const session = {
  accessToken: 'a',
  userId: 'auth|42',
  expiresAt: Date.now() + 900_000,
  idToken: null,
};

const DAILY = aBudget();
const FOLDER = aBudget({
  id: 'bud_2',
  scope: 'folder',
  folder: '/home/u/projects/alpha',
  period: 'month',
  limit: '50.00',
  mode: 'block',
  push: true,
});
const STATUS = aBudgetStatus([
  aStanding(),
  aStanding({ budgetId: 'bud_2', spent: '65.00', percent: 130, state: 'exceeded' }),
]);

/** What the panel says, by its field. */
const limitField = (): HTMLElement =>
  screen.getByRole('textbox', { name: t('usage.budgetForm.limit', { unit: 'dollars' }) });
const thresholdsField = (): HTMLElement =>
  screen.getByRole('textbox', { name: t('usage.budgetForm.thresholds') });

/** The body of the last call of `spy` to `path`. */
function bodyOf(
  spy: { readonly mock: { readonly calls: readonly unknown[][] } },
  path: string,
): unknown {
  return spy.mock.calls.filter(([called]) => called === path).at(-1)?.[1];
}

describe('the budgets tab — plan 16, B-28', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('shows each budget with an accessible bar, its state by icon and word, its mode, push and turn — S-112', async () => {
    budgetsBackend([DAILY, FOLDER, aBudget({ id: 'bud_3', period: 'month' })], STATUS);
    mountApp('/usage?tab=budgets');

    const daily = await screen.findByRole('progressbar', { name: 'Daily budget' });
    expect(daily).toHaveAttribute('aria-valuenow', '80');
    expect(daily).toHaveAttribute('aria-valuemin', '0');
    expect(daily).toHaveAttribute('aria-valuemax', '100');
    expect(daily).toHaveAttribute('aria-valuetext', '80 % — $8.00 of $10.00, Near the limit');

    const folder = screen.getByRole('progressbar', {
      name: 'Monthly budget for /home/u/projects/alpha',
    });
    expect(folder).toHaveAttribute('aria-valuenow', '130');
    expect(folder).toHaveAttribute('aria-valuemax', '130');

    const list = screen.getByRole('list', { name: t('usage.budget.listLabel') });
    const [first, second, third] = within(list).getAllByRole('listitem', { name: /budget/ });
    expect(first).toHaveTextContent(t('usage.budget.stateNear'));
    expect(first).toHaveTextContent('80 % — $8.00 of $10.00');
    expect(first).toHaveTextContent(t('usage.budget.modeNotify'));
    expect(first).toHaveTextContent(t('usage.budget.pushOff'));
    expect(first).toHaveTextContent(t('usage.budget.thresholds', { thresholds: '50 · 80 · 100' }));
    expect(first).toHaveTextContent(/Turns /);
    expect(second).toHaveTextContent(t('usage.budget.stateExceeded'));
    expect(second).toHaveTextContent(t('usage.budget.modeBlock'));
    expect(second).toHaveTextContent(t('usage.budget.pushOn'));
    // The state is never told by colour alone: an icon goes with the word.
    expect(
      within(first as HTMLElement)
        .getByText(t('usage.budget.stateNear'))
        .querySelector('svg'),
    ).not.toBeNull();
    expect(third).toHaveTextContent(t('usage.budget.noStanding'));
  });

  it('filters by scope and by state, and clears the filters when none is left — B-28', async () => {
    budgetsBackend([DAILY, FOLDER], STATUS);
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();
    await screen.findByRole('progressbar', { name: 'Daily budget' });

    await user.selectOptions(
      screen.getByRole('combobox', { name: t('usage.budget.filterScope') }),
      'folder',
    );
    expect(screen.queryByRole('progressbar', { name: 'Daily budget' })).toBeNull();
    expect(
      screen.getByRole('progressbar', { name: 'Monthly budget for /home/u/projects/alpha' }),
    ).toBeVisible();

    await user.selectOptions(
      screen.getByRole('combobox', { name: t('usage.budget.filterState') }),
      'near',
    );
    expect(screen.getByText(t('usage.budget.noMatch'))).toBeVisible();

    await user.click(screen.getByRole('button', { name: t('usage.budget.clearFilters') }));
    expect(screen.getAllByRole('progressbar')).toHaveLength(2);
  });

  it('teaches before the first budget, and creates one with a preview of where it would be — S-114, S-115', async () => {
    const get = budgetsBackend([], aBudgetStatus([]));
    const post = vi.spyOn(api, 'post').mockResolvedValue(aBudget({ limit: '10' }));
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();

    expect(await screen.findByText(t('usage.budget.emptyTitle'))).toBeVisible();
    expect(screen.getByText(t('usage.budget.emptyBody'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('usage.budget.emptyAction') }));

    const dialog = await screen.findByRole('dialog', { name: t('usage.budgetForm.titleNew') });
    expect(within(dialog).queryByRole('status')).toBeNull();
    await user.type(limitField(), '10');

    // Today's spend of the fake summary is $1.25: 12 % of ten dollars.
    expect(
      await within(dialog).findByText(t('usage.budgetForm.previewDay', { percent: 12 })),
    ).toBeVisible();
    const budgetReads = callsTo(get, '/usage/budgets').length;
    await user.click(within(dialog).getByRole('button', { name: t('usage.budgetForm.save') }));

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(bodyOf(post, '/usage/budgets')).toEqual({
      scope: 'user',
      folder: null,
      period: 'day',
      unit: 'usd',
      limit: '10',
      thresholds: [50, 80, 100],
      mode: 'notify',
      push: false,
    });
    await waitFor(() => {
      expect(callsTo(get, '/usage/budgets').length).toBeGreaterThan(budgetReads);
    });
  });

  it('checks every field as it is typed, the folder picked from a list and never typed — S-114', async () => {
    const get = budgetsBackend([DAILY], STATUS);
    const post = vi.spyOn(api, 'post').mockResolvedValue(FOLDER);
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: t('usage.budget.new') }));
    const dialog = await screen.findByRole('dialog', { name: t('usage.budgetForm.titleNew') });
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: t('usage.budgetForm.scope') }),
      'folder',
    );
    await user.selectOptions(
      within(dialog).getByRole('combobox', { name: t('usage.budgetForm.period') }),
      'month',
    );

    await user.type(limitField(), 'abc');
    expect(within(dialog).getByText(t('usage.budgetForm.limitInvalidUsd'))).toBeVisible();
    expect(limitField()).toHaveAttribute('aria-invalid', 'true');
    expect(limitField()).toHaveAccessibleDescription(t('usage.budgetForm.limitInvalidUsd'));
    await user.clear(thresholdsField());
    await user.type(thresholdsField(), '0, 101');
    expect(within(dialog).getByText(t('usage.budgetForm.thresholdsInvalid'))).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: t('usage.budgetForm.save') }));
    expect(within(dialog).getByText(t('usage.budgetForm.folderRequired'))).toBeVisible();
    expect(post).not.toHaveBeenCalled();

    const folder = within(dialog).getByRole('combobox', { name: t('usage.budgetForm.folder') });
    expect(folder.tagName).toBe('SELECT');
    await user.selectOptions(folder, '/home/u/projects/alpha');
    await user.clear(limitField());
    await user.type(limitField(), '5');
    await user.clear(thresholdsField());
    await user.type(thresholdsField(), '90, 75');
    await user.click(within(dialog).getByRole('radio', { name: t('usage.budgetForm.modeBlock') }));
    await user.click(within(dialog).getByRole('checkbox', { name: t('usage.budgetForm.push') }));

    expect(
      await within(dialog).findByText(t('usage.budgetForm.previewMonth', { percent: 25 })),
    ).toBeVisible();
    expect(
      callsTo(get, '/usage/summary').some(
        (asked) => asked.get('folder') === '/home/u/projects/alpha',
      ),
    ).toBe(true);
    expect(within(dialog).queryByText(t('usage.budgetForm.limitInvalidUsd'))).toBeNull();

    await user.click(within(dialog).getByRole('button', { name: t('usage.budgetForm.save') }));
    await waitFor(() => {
      expect(bodyOf(post, '/usage/budgets')).toEqual({
        scope: 'folder',
        folder: '/home/u/projects/alpha',
        period: 'month',
        unit: 'usd',
        limit: '5',
        thresholds: [75, 90],
        mode: 'block',
        push: true,
      });
    });
  });

  it('says what the server refused — above the buttons, and beside the field it names', async () => {
    budgetsBackend([], aBudgetStatus([]));
    vi.spyOn(api, 'post')
      .mockRejectedValueOnce(
        new AppError('USAGE_BUDGET_CONFLICT', 'usage.error.budgetConflict', 'trace-1'),
      )
      .mockRejectedValueOnce(
        new AppError('INVALID_INPUT', 'common.error.invalidInput', 'trace-2', {}, [
          { field: 'limit', rule: 'custom' },
        ]),
      );
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: t('usage.budget.new') }));
    const dialog = await screen.findByRole('dialog', { name: t('usage.budgetForm.titleNew') });
    await user.type(limitField(), '10');
    await user.click(within(dialog).getByRole('button', { name: t('usage.budgetForm.save') }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('usage.error.budgetConflict'),
    );

    await user.click(within(dialog).getByRole('button', { name: t('usage.budgetForm.save') }));
    expect(await within(dialog).findByText(t('usage.budgetForm.limitRefused'))).toBeVisible();

    await user.click(within(dialog).getByRole('button', { name: t('usage.budgetForm.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('edits from the row menu: the scope and the period fixed, and only what changed sent', async () => {
    budgetsBackend([DAILY], STATUS);
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(aBudget({ limit: '20' }));
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: t('usage.budget.menu', { name: 'Daily budget' }) }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('usage.budget.edit') }));

    const dialog = await screen.findByRole('dialog', {
      name: t('usage.budgetForm.titleEdit', { name: 'Daily budget' }),
    });
    expect(
      within(dialog).getByRole('combobox', { name: t('usage.budgetForm.scope') }),
    ).toBeDisabled();
    expect(
      within(dialog).getByRole('combobox', { name: t('usage.budgetForm.period') }),
    ).toBeDisabled();
    expect(limitField()).toHaveValue('10.00');
    await user.clear(limitField());
    await user.type(limitField(), '20');
    await user.click(within(dialog).getByRole('radio', { name: t('usage.budgetForm.modeBlock') }));
    await user.click(within(dialog).getByRole('button', { name: t('usage.budgetForm.save') }));

    await waitFor(() => {
      expect(patch).toHaveBeenCalledWith('/usage/budgets/bud_1', {
        limit: '20',
        unit: 'usd',
        mode: 'block',
      });
    });
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
  });

  it('deletes with no question, and the undo of the toast restores the same values — S-113', async () => {
    const custom = aBudget({ thresholds: [25, 75], mode: 'block', push: true });
    budgetsBackend([custom], STATUS);
    const remove = vi.spyOn(api, 'delete').mockResolvedValue({ ...custom, deletedAt: 'x' });
    const post = vi
      .spyOn(api, 'post')
      .mockImplementation((path: string) =>
        Promise.resolve(path === '/usage/budgets' ? custom : {}),
      );
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', { name: t('usage.budget.menu', { name: 'Daily budget' }) }),
    );
    await user.click(await screen.findByRole('menuitem', { name: t('usage.budget.delete') }));

    expect(remove).toHaveBeenCalledWith('/usage/budgets/bud_1');
    expect(screen.queryByRole('alertdialog')).toBeNull();
    expect(
      await screen.findByText(t('usage.budget.deleted', { name: 'Daily budget' })),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('usage.budget.undo') }));

    await waitFor(() => {
      expect(bodyOf(post, '/usage/budgets')).toEqual({
        scope: 'user',
        folder: null,
        period: 'day',
        unit: 'usd',
        limit: '10.00',
        thresholds: [25, 75],
        mode: 'block',
        push: true,
      });
    });
  });

  it('says why a delete or its undo failed', async () => {
    budgetsBackend([DAILY], STATUS);
    vi.spyOn(api, 'delete')
      .mockRejectedValueOnce(
        new AppError('USAGE_BUDGET_NOT_FOUND', 'usage.error.budgetNotFound', 'trace-3'),
      )
      .mockResolvedValue(DAILY);
    vi.spyOn(api, 'post').mockImplementation((path: string) =>
      path === '/usage/budgets'
        ? Promise.reject(new AppError('USAGE_BUDGET_CONFLICT', 'usage.error.budgetConflict', 'tr'))
        : Promise.resolve({}),
    );
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();
    const menu = async (): Promise<void> => {
      await user.click(
        await screen.findByRole('button', {
          name: t('usage.budget.menu', { name: 'Daily budget' }),
        }),
      );
      await user.click(await screen.findByRole('menuitem', { name: t('usage.budget.delete') }));
    };

    await menu();
    expect(await screen.findByText(t('usage.error.budgetNotFound'))).toBeVisible();

    await menu();
    await user.click(await screen.findByRole('button', { name: t('usage.budget.undo') }));
    expect(await screen.findByText(t('usage.error.budgetConflict'))).toBeVisible();
  });

  it('offers the same actions on a right click', async () => {
    budgetsBackend([DAILY], STATUS);
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();

    const item = await screen.findByRole('listitem', { name: 'Daily budget' });
    fireEvent.contextMenu(item);
    const menu = await screen.findByRole('menu', {
      name: t('usage.budget.menu', { name: 'Daily budget' }),
    });
    expect(within(menu).getByRole('menuitem', { name: t('usage.budget.delete') })).toBeVisible();
    await user.click(within(menu).getByRole('menuitem', { name: t('usage.budget.edit') }));

    expect(
      await screen.findByRole('dialog', {
        name: t('usage.budgetForm.titleEdit', { name: 'Daily budget' }),
      }),
    ).toBeVisible();
  });

  it('opens a new budget from the palette and from Mod+K B on any tab, and acts on each budget — S-85, D-33', async () => {
    budgetsBackend([DAILY], STATUS);
    const remove = vi.spyOn(api, 'delete').mockResolvedValue(DAILY);
    const mounted = mountApp('/usage?tab=folders');
    const user = userEvent.setup();
    await screen.findByRole('heading', { level: 1, name: t('usage.screen.title') });

    await waitFor(() => {
      expect(commandRegistry.command('usage.newBudget')).toBeDefined();
    });
    await executeCommand('usage.newBudget', t as never);
    expect(
      await screen.findByRole('dialog', { name: t('usage.budgetForm.titleNew') }),
    ).toBeVisible();
    await waitFor(() => {
      expect(mounted.search()).toMatchObject({ tab: 'budgets' });
    });
    await user.click(screen.getByRole('button', { name: t('usage.budgetForm.cancel') }));

    await user.keyboard('{Control>}k{/Control}b');
    expect(
      await screen.findByRole('dialog', { name: t('usage.budgetForm.titleNew') }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('usage.budgetForm.cancel') }));

    await waitFor(() => {
      expect(commandRegistry.command('usage.editBudget.bud_1')).toBeDefined();
    });
    await executeCommand('usage.editBudget.bud_1', t as never);
    expect(
      await screen.findByRole('dialog', {
        name: t('usage.budgetForm.titleEdit', { name: 'Daily budget' }),
      }),
    ).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('usage.budgetForm.cancel') }));

    await executeCommand('usage.deleteBudget.bud_1', t as never);
    expect(remove).toHaveBeenCalledWith('/usage/budgets/bud_1');

    await user.click(await screen.findByRole('button', { name: t('help.panel.open') }));
    const shortcuts = await screen.findByRole('region', { name: t('help.section.shortcuts') });
    expect(within(shortcuts).getByText(t('usage.command.newBudget'))).toBeVisible();
  });

  it('shows the tab before the first turn: a budget can come first', async () => {
    budgetsBackend([], aBudgetStatus([]), { summary: () => Promise.resolve(anEmptySummary()) });
    mountApp('/usage?tab=budgets');

    expect(await screen.findByText(t('usage.budget.emptyTitle'))).toBeVisible();
    expect(screen.queryByText(t('usage.empty.title'))).toBeNull();
  });

  it('says why the budgets could not be read, and reads them again', async () => {
    let fail = true;
    usageBackend({
      budgets: () =>
        fail
          ? Promise.reject(new AppError('SERVICE_UNAVAILABLE', 'common.error.unexpected', 'tr-b'))
          : Promise.resolve({ budgets: [DAILY] }),
      budgetStatus: () => Promise.resolve(STATUS),
    });
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent(t('common.error.unexpected'));
    fail = false;
    await user.click(within(alert).getByRole('button', { name: t('common.action.retry') }));

    expect(await screen.findByRole('progressbar', { name: 'Daily budget' })).toBeVisible();
  });
});

describe('the help of the budgets — plan 16, B-29, S-115', () => {
  beforeEach(() => {
    useAuthStore.setState({ status: 'unknown', session: null });
    vi.spyOn(authService, 'renewSession').mockResolvedValue(session);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    document.documentElement.classList.remove('dark');
  });

  it('has every part, translated, and each "learn more" opens the right one', async () => {
    budgetsBackend([], aBudgetStatus([]));
    mountApp('/usage?tab=budgets', 'pt-BR');
    const pt = translator('pt-BR');
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', {
        name: pt('help.learnMore.label', { topic: pt('usage.topic.budgets') }),
      }),
    );
    const help = await screen.findByRole('complementary', { name: /Ajuda/ });
    for (const key of [
      'usage.help.budgetWhatHeading',
      'usage.help.budgetModesHeading',
      'usage.help.budgetSoftHeading',
      'usage.help.budgetCeilingHeading',
      'usage.help.budgetPeriodHeading',
      'usage.help.budgetFolderHeading',
      'usage.help.budgetUnitsHeading',
      'usage.help.budgetPushHeading',
    ]) {
      expect(within(help).getByRole('heading', { name: pt(key) })).toBeInTheDocument();
    }
    expect(within(help).getByText(pt('usage.help.budgetCeilingBody'))).toBeInTheDocument();
    expect(pt('usage.help.budgetCeilingBody')).toContain('RC_SESSION_MAX_BUDGET_USD');
    await waitFor(() => {
      expect(document.getElementById('help-usage-budget-what')).toHaveFocus();
    });
  });

  it('opens the part about the soft limit from the list', async () => {
    budgetsBackend([DAILY], STATUS);
    mountApp('/usage?tab=budgets');
    const user = userEvent.setup();

    await user.click(
      await screen.findByRole('button', {
        name: t('help.learnMore.label', { topic: t('usage.topic.budgetLimit') }),
      }),
    );
    await waitFor(() => {
      expect(document.getElementById('help-usage-budget-soft')).toHaveFocus();
    });
  });

  it('names every icon control, with a tooltip of the same words', async () => {
    budgetsBackend([DAILY, FOLDER], STATUS);
    mountApp('/usage?tab=budgets');
    await screen.findByRole('progressbar', { name: 'Daily budget' });

    const list = screen.getByRole('list', { name: t('usage.budget.listLabel') });
    const iconOnly = within(list)
      .getAllByRole('button')
      .filter((control) => (control.textContent ?? '').trim() === '');
    expect(iconOnly).toHaveLength(2);
    for (const control of iconOnly) {
      expect(control.getAttribute('aria-label') ?? '').not.toBe('');
      expect(control).toHaveAttribute('data-state');
    }
  });

  it.each([
    ['light', false],
    ['dark', true],
  ])('has no accessibility violation, in the %s theme — list and panel', async (_theme, dark) => {
    if (dark) document.documentElement.classList.add('dark');
    budgetsBackend([DAILY, FOLDER], STATUS);
    const { container } = mountApp('/usage?tab=budgets');
    const user = userEvent.setup();
    await screen.findByRole('progressbar', { name: 'Daily budget' });

    expect(await axe(container)).toHaveNoViolations();

    await user.click(screen.getByRole('button', { name: t('usage.budget.new') }));
    const dialog = await screen.findByRole('dialog', { name: t('usage.budgetForm.titleNew') });
    await user.type(limitField(), 'x');
    expect(await axe(dialog)).toHaveNoViolations();
  });
});
