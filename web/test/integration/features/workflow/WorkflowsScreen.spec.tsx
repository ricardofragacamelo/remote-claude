import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';

import { WorkflowsScreen } from '@/features/workflow';
import {
  aCheck,
  aDetail,
  anActivation,
  anInput,
  aRefusal,
  aRunWith,
  aSummary,
  aVersion,
  aWorkflowsBackend,
  inFlight,
  PLAIN_TEXT,
} from '../../../support/workflow-definitions';
import type { WorkflowsState } from '../../../support/workflow-definitions';
import { render, translator } from '../../../support/render';

vi.mock('@/features/editor', async () => (await import('../../../support/editor-fake')).editorFake);

const t = translator('en');

const onSave = vi.fn();
const onOpenRun = vi.fn();
const onEdit = vi.fn();

/** One workflow in each state of the list (S-188). */
const FOUR = [
  aSummary('active-one', { lastRun: { id: 'run-1', status: 'succeeded', startedAt: null } }),
  aSummary('pending-one', { latestVersion: 2, activeVersion: 1 }),
  aSummary('inactive-one', { activeVersion: null, activeValid: null }),
  aSummary('invalid-one', {
    activeVersion: null,
    valid: false,
    lastRun: { id: 'run-2', status: 'exploded', startedAt: null },
  }),
];

function show(state: WorkflowsState = { items: FOUR }, locale: 'en' | 'pt-BR' = 'en') {
  const backend = aWorkflowsBackend(state);
  const view = render(<WorkflowsScreen onSave={onSave} onOpenRun={onOpenRun} />, locale);
  return { backend, view, user: userEvent.setup() };
}

/** The row of a workflow, by the header cell that names it. */
const row = (name: string): HTMLElement => {
  const cell = screen.getByRole('rowheader', { name });
  return cell.closest('tr') ?? cell;
};
const button = (name: string) => screen.getByRole('button', { name });

type User = ReturnType<typeof userEvent.setup>;

/** Opens the `⋯` of a row, and reads what it offers. */
async function openMenuOf(user: User, name: string): Promise<(string | null)[]> {
  await user.click(
    within(row(name)).getByRole('button', { name: t('workflow.list.rowMenu', { name }) }),
  );
  return (await screen.findAllByRole('menuitem')).map((item) => item.textContent);
}

/** Runs one action of the `⋯` of a row. */
async function choose(user: User, name: string, action: string): Promise<void> {
  await openMenuOf(user, name);
  await user.click(screen.getByRole('menuitem', { name: action }));
}

/** One of the ways of "New workflow". */
async function startBy(user: User, way: string, speak = t): Promise<void> {
  await user.click(await screen.findByRole('button', { name: speak('workflow.list.new') }));
  await user.click(await screen.findByRole('menuitem', { name: speak(way) }));
}

/** One action of the `⋯` of the bar. */
async function fromTheBar(user: User, action: string): Promise<void> {
  await user.click(await screen.findByRole('button', { name: t('workflow.list.more') }));
  await user.click(await screen.findByRole('menuitem', { name: t(action) }));
}

/** Selects one row. */
const select = (user: User, name: string) =>
  user.click(
    within(row(name)).getByRole('checkbox', { name: t('workflow.list.selectOne', { name }) }),
  );

afterEach(() => {
  vi.restoreAllMocks();
  onSave.mockClear();
  onOpenRun.mockClear();
  onEdit.mockClear();
});

describe('the workflows screen — plan 32, F7', () => {
  it('lists each workflow with its state, last run and actions — S-188', async () => {
    const { user } = show();

    expect(await screen.findByRole('table', { name: t('workflow.list.caption') })).toBeVisible();
    expect(within(row('active-one')).getByText(t('workflow.state.active'))).toBeVisible();
    expect(within(row('pending-one')).getByText(t('workflow.state.pending'))).toBeVisible();
    expect(within(row('inactive-one')).getByText(t('workflow.state.inactive'))).toBeVisible();
    expect(within(row('invalid-one')).getByText(t('workflow.state.invalid'))).toBeVisible();

    const activate = t('workflow.list.activate');
    expect(within(row('pending-one')).getByRole('button', { name: activate })).toBeVisible();
    expect(within(row('inactive-one')).getByRole('button', { name: activate })).toBeVisible();
    expect(within(row('active-one')).queryByRole('button', { name: activate })).toBeNull();
    expect(
      within(row('invalid-one')).getByRole('button', { name: t('workflow.list.why') }),
    ).toBeVisible();
    expect(
      within(row('inactive-one')).queryByRole('button', { name: t('workflow.list.run') }),
    ).toBeNull();
    expect(within(row('inactive-one')).getByText(t('workflow.list.neverRan'))).toBeVisible();

    await user.click(
      within(row('active-one')).getByRole('button', { name: t('workflow.runStatus.succeeded') }),
    );
    expect(onOpenRun).toHaveBeenCalledWith('run-1');
    await user.click(
      within(row('invalid-one')).getByRole('button', { name: t('workflow.runStatus.unknown') }),
    );
    expect(onOpenRun).toHaveBeenLastCalledWith('run-2');
  });

  it('opens the editor of a workflow from its row — plan 36, B-08, S-31', async () => {
    aWorkflowsBackend({ items: FOUR });
    const onEdit = vi.fn();
    render(<WorkflowsScreen onSave={onSave} onOpenRun={onOpenRun} onEdit={onEdit} />);
    const user = userEvent.setup();

    const pending = await screen.findByRole('rowheader', { name: 'pending-one' });
    await user.click(within(pending).getByRole('button', { name: 'pending-one' }));
    expect(onEdit).toHaveBeenCalledWith('pending-one');

    await choose(user, 'active-one', t('workflow.list.edit'));
    expect(onEdit).toHaveBeenLastCalledWith('active-one');
  });

  it('offers no editor where the screen has none to open', async () => {
    const { user } = show();
    const pending = await screen.findByRole('rowheader', { name: 'pending-one' });
    expect(within(pending).queryByRole('button')).toBeNull();
    expect(await openMenuOf(user, 'pending-one')).not.toContain(t('workflow.list.edit'));
  });

  it('marks the workflows that wanted the same request, with what to do about it — plan 35, S-109', async () => {
    const answerer = (id: string) => ({ workflowId: id, workflowName: id });
    show({
      items: [
        aSummary('architect', { conflictsWith: [answerer('reviewer')] }),
        aSummary('reviewer', { conflictsWith: [answerer('architect')] }),
        aSummary('alone'),
      ],
    });

    const architect = await screen.findByRole('rowheader', { name: /^architect/ });
    const badge = within(architect).getByRole('note');
    expect(badge).toHaveTextContent(t('workflow.conflict.badge', { workflows: 'reviewer' }));
    expect(badge).toHaveAttribute('title', t('workflow.conflict.why'));
    expect(
      within(screen.getByRole('rowheader', { name: /^reviewer/ })).getByRole('note'),
    ).toHaveTextContent(t('workflow.conflict.badge', { workflows: 'architect' }));
    expect(within(screen.getByRole('rowheader', { name: 'alone' })).queryByRole('note')).toBeNull();
  });

  it('keeps a newer invalid version out of review: the active one stays active — S-188', async () => {
    show({
      items: [aSummary('broken-next', { latestVersion: 3, activeVersion: 2, valid: false })],
    });

    expect(
      within(await screen.findByRole('row', { name: /broken-next/ })).getByText(
        t('workflow.state.active'),
      ),
    ).toBeVisible();
  });

  it('says it is reading, then what failed, and what would be here when there is nothing — S-188', async () => {
    const pending = aWorkflowsBackend();
    pending.answer('get', '/workflows', inFlight());
    const first = render(<WorkflowsScreen onSave={onSave} onOpenRun={onOpenRun} />);
    expect(screen.getByRole('status', { name: t('workflow.list.loading') })).toBeVisible();
    first.unmount();

    pending.answer('get', '/workflows', () =>
      Promise.reject(aRefusal('NETWORK_UNREACHABLE', 'common.error.offline')),
    );
    const second = render(<WorkflowsScreen onSave={onSave} onOpenRun={onOpenRun} />);
    expect(await screen.findByText(t('common.error.offline'))).toBeVisible();
    second.unmount();

    show({ items: [] });
    expect(await screen.findByText(t('workflow.list.empty'))).toBeVisible();
    expect(screen.getByText(t('workflow.list.emptyHelp'))).toBeVisible();
  });

  it('reads the list again by "try again", once the backend is back — S-277', async () => {
    const backend = aWorkflowsBackend({ items: FOUR });
    const down = () => Promise.reject(aRefusal('NETWORK_UNREACHABLE', 'common.error.offline'));
    backend.answer('get', '/workflows', down);
    render(<WorkflowsScreen onSave={onSave} onOpenRun={onOpenRun} />);
    const user = userEvent.setup();

    expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.offline'));
    backend.answer('get', '/workflows', () =>
      Promise.resolve({ items: FOUR, paused: false, held: 0 }),
    );
    await user.click(button(t('common.action.retry')));
    expect(await screen.findByRole('table')).toBeVisible();
    expect(screen.queryByRole('alert')).toBeNull();

    // A later read that fails never takes the list away: it is said above it.
    backend.answer('get', '/workflows', down);
    await choose(user, 'active-one', t('workflow.list.deactivate'));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.offline'));
    expect(row('active-one')).toBeVisible();
  });

  it('asks before pausing everything, says how many runs it pauses, and resumes at once — S-193', async () => {
    const { backend, user } = show({
      items: FOUR,
      held: 4,
      runs: [aRunWith('r1', 'running'), aRunWith('r2', 'waiting'), aRunWith('r3', 'succeeded')],
    });

    await fromTheBar(user, 'workflow.switch.pause');
    const dialog = await screen.findByRole('dialog', { name: t('workflow.switch.title') });
    expect(
      await within(dialog).findByText(t('workflow.switch.description', { count: 2 })),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: t('workflow.switch.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(backend.bodies('put', '/workflows/pause')).toEqual([]);

    await fromTheBar(user, 'workflow.switch.pause');
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('workflow.switch.confirm'),
      }),
    );
    const resume = await screen.findByRole('button', {
      name: t('workflow.switch.resume', { held: 4 }),
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    // Said on the screen with the way back, never left inside a menu (S-270).
    expect(screen.getByRole('status')).toHaveTextContent(t('workflow.switch.paused'));

    await user.click(resume);
    await waitFor(() => {
      expect(screen.queryByText(t('workflow.switch.paused'))).toBeNull();
    });
    expect(backend.bodies('put', '/workflows/pause')).toEqual([
      { paused: true },
      { paused: false },
    ]);
  });

  it('holds the confirmation of the switch while it is being applied — S-193', async () => {
    const { backend, user } = show();
    backend.answer('put', '/workflows/pause', inFlight());

    await fromTheBar(user, 'workflow.switch.pause');
    const confirm = within(await screen.findByRole('dialog')).getByRole('button', {
      name: t('workflow.switch.confirm'),
    });
    await user.click(confirm);
    await waitFor(() => {
      expect(confirm).toBeDisabled();
    });
  });

  it('exports one as its file, a selection as a zip, and turns one off', async () => {
    const { backend, user } = show();
    await screen.findByRole('table');

    for (const name of ['active-one', 'pending-one', 'invalid-one', 'invalid-one']) {
      await select(user, name);
    }
    await user.click(button(t('workflow.selection.export')));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(expect.any(Blob), 'workflows.zip');
    });
    expect(backend.bodies('bytes', '/workflows/export')).toEqual([
      { ids: ['active-one', 'pending-one'] },
    ]);

    await choose(user, 'inactive-one', t('workflow.list.export'));
    await waitFor(() => {
      expect(onSave).toHaveBeenLastCalledWith(expect.any(Blob), 'review.yaml');
    });

    await choose(user, 'active-one', t('workflow.list.deactivate'));
    await waitFor(() => {
      expect(backend.bodies('delete', '/workflows/active-one/activation')).toHaveLength(1);
    });
  });

  it.each([
    [
      'turned off',
      'delete',
      '/workflows/active-one/activation',
      'active-one',
      'workflow.list.deactivate',
    ],
    ['exported', 'bytes', '/workflows/inactive-one/export', 'inactive-one', 'workflow.list.export'],
  ] as const)(
    'says what the server refused when a workflow could not be %s',
    async (_what, verb, path, name, action) => {
      const { backend, user } = show();
      backend.answer(verb, path, () =>
        Promise.reject(aRefusal('WORKFLOW_NOT_FOUND', 'workflow.error.notFound')),
      );
      await screen.findByRole('table');

      await choose(user, name, t(action));
      expect(await screen.findByRole('alert')).toHaveTextContent(t('workflow.error.notFound'));
      expect(onSave).not.toHaveBeenCalled();
    },
  );

  it('says what the server refused when the selection could not be exported', async () => {
    const { backend, user } = show();
    backend.answer('bytes', '/workflows/export', () =>
      Promise.reject(aRefusal('NETWORK_UNREACHABLE', 'common.error.offline')),
    );
    await screen.findByRole('table');

    await select(user, 'active-one');
    await user.click(button(t('workflow.selection.export')));
    expect(await screen.findByRole('alert')).toHaveTextContent(t('common.error.offline'));
  });

  it('opens the review of the version to activate, and of the reasons of an invalid one — S-189, S-190', async () => {
    const { user } = show({
      items: FOUR,
      details: {
        'inactive-one': aDetail('inactive-one', aVersion(1, PLAIN_TEXT)),
        'invalid-one': aDetail(
          'invalid-one',
          aVersion(1, 'name: x', aCheck({ valid: false, errors: [] })),
        ),
      },
    });
    await screen.findByRole('table');

    await user.click(
      within(row('inactive-one')).getByRole('button', { name: t('workflow.list.activate') }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: t('workflow.activation.title', { name: 'inactive-one' }),
    });
    expect(await within(dialog).findByLabelText(t('workflow.activation.text'))).toHaveTextContent(
      'name: plain',
    );
    await user.click(within(dialog).getByRole('button', { name: t('workflow.activation.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(
      within(row('invalid-one')).getByRole('button', { name: t('workflow.list.why') }),
    );
    expect(
      await screen.findByRole('dialog', {
        name: t('workflow.activation.title', { name: 'invalid-one' }),
      }),
    ).toBeVisible();
  });

  it('opens the import on the paste tab for "Blank" where there is no editor, on upload for "Import" — S-191', async () => {
    const { user } = show();
    await screen.findByRole('table');

    await startBy(user, 'workflow.newMenu.blank');
    const pasted = await screen.findByRole('dialog', { name: t('workflow.import.title') });
    expect(within(pasted).getByRole('tab', { name: t('workflow.import.paste') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(within(pasted).getByRole('button', { name: t('workflow.import.cancel') }));

    await startBy(user, 'workflow.newMenu.import');
    expect(
      within(await screen.findByRole('dialog')).getByRole('tab', {
        name: t('workflow.import.upload'),
      }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('opens the save into a folder named after the workflow', async () => {
    const { user } = show();
    await screen.findByRole('table');

    await choose(user, 'pending-one', t('workflow.list.exportTo'));
    const dialog = await screen.findByRole('dialog', {
      name: t('workflow.exportTo.title', { name: 'pending-one' }),
    });
    expect(within(dialog).getByRole('textbox')).toHaveValue('pending-one.yaml');
  });

  it('runs one by hand from the form of its inputs, and opens the run started — S-195', async () => {
    const outline = { trigger: 'manual', inputs: [anInput('topic', 'text')], steps: [] };
    // A newer version waits for review with other inputs: the form asks what the active one asks.
    const newer = { ...outline, inputs: [anInput('other', 'text')] };
    const { backend, user } = show({
      items: FOUR,
      details: {
        'active-one': aDetail('active-one', aVersion(2, PLAIN_TEXT, aCheck({ outline: newer })), {
          active: anActivation(1),
        }),
        'pending-one': aDetail('pending-one', aVersion(2, PLAIN_TEXT), {
          active: anActivation(1),
        }),
      },
      versions: {
        'active-one@1': aVersion(1, PLAIN_TEXT, aCheck({ outline })),
        'pending-one@1': aVersion(1, PLAIN_TEXT),
      },
    });
    await screen.findByRole('table');

    await user.click(
      within(row('active-one')).getByRole('button', { name: t('workflow.list.run') }),
    );
    const dialog = await screen.findByRole('dialog', {
      name: t('workflow.run.title', { name: 'active-one' }),
    });
    await user.type(within(dialog).getByRole('textbox', { name: 'topic' }), 'tests');
    await user.click(within(dialog).getByRole('button', { name: t('workflow.run.confirm') }));

    await waitFor(() => {
      expect(onOpenRun).toHaveBeenCalledWith('run-9');
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(backend.bodies('post', '/workflows/active-one/runs')).toEqual([
      { inputs: { topic: 'tests' } },
    ]);

    backend.answer('post', '/workflows/pending-one/runs', () =>
      Promise.resolve({ runId: null, held: true }),
    );
    await choose(user, 'pending-one', t('workflow.list.run'));
    const held = await screen.findByRole('dialog');
    expect(within(held).getByText(t('workflow.run.noInputs'))).toBeVisible();
    await user.click(within(held).getByRole('button', { name: t('workflow.run.confirm') }));
    // Held by the global switch: no run to open — the dialog says it waits in the queue (S-228).
    expect(await within(held).findByRole('status')).toHaveTextContent(t('workflow.run.held'));
    await user.click(within(held).getByRole('button', { name: t('workflow.run.close') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(onOpenRun).toHaveBeenCalledTimes(1);
  });

  it('speaks Portuguese, and passes axe — S-194', async () => {
    const pt = translator('pt-BR');
    const { view } = show({ items: FOUR }, 'pt-BR');

    expect(await screen.findByRole('table', { name: pt('workflow.list.caption') })).toBeVisible();
    expect(screen.getByRole('button', { name: pt('workflow.list.new') })).toBeVisible();
    expect(screen.getByRole('button', { name: pt('workflow.list.more') })).toBeVisible();
    expect(within(row('pending-one')).getByText(pt('workflow.state.pending'))).toBeVisible();
    expect(await axe(view.container)).toHaveNoViolations();
  });
});

/** The screen with an editor to open — "New" makes the workflow and opens it there (D-50). */
function showWithEditor(state: WorkflowsState = { items: [] }, locale: 'en' | 'pt-BR' = 'en') {
  const backend = aWorkflowsBackend(state);
  const view = render(
    <WorkflowsScreen onSave={onSave} onOpenRun={onOpenRun} onEdit={onEdit} />,
    locale,
  );
  return { backend, view, user: userEvent.setup() };
}

const CREATED = aDetail('w-new', aVersion(1, PLAIN_TEXT));

describe('"New workflow" opens the editor — plan 36, D-50', () => {
  it('makes the workflow from a name, with one step, and opens its editor — S-161', async () => {
    const { backend, user } = showWithEditor();
    backend.answer('post', '/workflows', () => Promise.resolve(CREATED));
    expect(await screen.findByText(t('workflow.list.emptyHelp'))).toBeVisible();

    await startBy(user, 'workflow.newMenu.blank');
    const dialog = await screen.findByRole('dialog', { name: t('workflow.create.title') });
    const name = within(dialog).getByLabelText(t('workflow.create.name'));
    expect(name).toHaveValue(t('workflow.create.defaultName'));
    await user.clear(name);
    await user.type(name, '  Review: the plan  ');
    await user.click(within(dialog).getByRole('button', { name: t('workflow.create.confirm') }));

    await waitFor(() => {
      expect(onEdit).toHaveBeenCalledWith('w-new');
    });
    const [body] = backend.bodies('post', '/workflows') as { yaml: string }[];
    expect(body?.yaml).toContain('name: "Review: the plan"\n');
    expect(body?.yaml).toContain(`message: ${JSON.stringify(t('workflow.create.starter'))}`);
  });

  it('refuses an empty name, and Enter makes it once there is one', async () => {
    const { backend, user } = showWithEditor();
    backend.answer('post', '/workflows', () => Promise.resolve(CREATED));
    await startBy(user, 'workflow.newMenu.blank');
    const dialog = await screen.findByRole('dialog', { name: t('workflow.create.title') });
    const name = within(dialog).getByLabelText(t('workflow.create.name'));
    const confirm = within(dialog).getByRole('button', { name: t('workflow.create.confirm') });

    await user.clear(name);
    await user.type(name, '   ');
    expect(confirm).toBeDisabled();
    await user.type(name, '{Enter}');
    expect(backend.bodies('post', '/workflows')).toHaveLength(0);

    await user.type(name, 'Daily');
    await user.type(name, '{Enter}');
    await waitFor(() => {
      expect(onEdit).toHaveBeenCalledWith('w-new');
    });
    expect(backend.bodies('post', '/workflows')).toHaveLength(1);
  });

  it('keeps the name and says why when the backend refuses', async () => {
    const { backend, user } = showWithEditor();
    backend.answer('post', '/workflows', () =>
      Promise.reject(aRefusal('WORKFLOW_NOT_FOUND', 'workflow.error.notFound')),
    );
    await startBy(user, 'workflow.newMenu.blank');
    const dialog = await screen.findByRole('dialog', { name: t('workflow.create.title') });
    await user.click(within(dialog).getByRole('button', { name: t('workflow.create.confirm') }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent(
      t('workflow.error.notFound'),
    );
    expect(within(dialog).getByLabelText(t('workflow.create.name'))).toHaveValue(
      t('workflow.create.defaultName'),
    );
    expect(onEdit).not.toHaveBeenCalled();
  });

  it('goes to the import on its paste tab by "Paste a text", and closes by "Cancel"', async () => {
    const { user } = showWithEditor();
    await startBy(user, 'workflow.newMenu.blank');
    let dialog = await screen.findByRole('dialog', { name: t('workflow.create.title') });
    await user.click(within(dialog).getByRole('button', { name: t('workflow.create.cancel') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    await startBy(user, 'workflow.newMenu.blank');
    dialog = await screen.findByRole('dialog', { name: t('workflow.create.title') });
    await user.click(within(dialog).getByRole('button', { name: t('workflow.create.paste') }));
    const pasted = await screen.findByRole('dialog', { name: t('workflow.import.title') });
    expect(within(pasted).getByRole('tab', { name: t('workflow.import.paste') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
  });

  it('speaks Portuguese, and passes axe', async () => {
    const pt = translator('pt-BR');
    const { view, user } = showWithEditor({ items: [] }, 'pt-BR');
    await startBy(user, 'workflow.newMenu.blank', pt);
    const dialog = await screen.findByRole('dialog', { name: pt('workflow.create.title') });
    expect(within(dialog).getByLabelText(pt('workflow.create.name'))).toHaveValue('Novo workflow');
    expect(await axe(view.baseElement)).toHaveNoViolations();
  });
});

describe('the list, one button per row — plan 32, D-85', () => {
  it.each([
    ['active-one', 'run', ['run', 'deactivate', 'export', 'exportTo', 'delete']],
    ['pending-one', 'activate', ['run', 'activate', 'deactivate', 'export', 'exportTo', 'delete']],
    ['inactive-one', 'activate', ['activate', 'export', 'exportTo', 'delete']],
    ['invalid-one', 'why', ['why', 'export', 'exportTo', 'delete']],
  ])(
    '%s shows the button of its state, and the rest in its ⋯ and by a right click — S-268',
    async (name, primary, rest) => {
      const { user } = show();
      await screen.findByRole('table');
      const words = rest.map((key) => t(`workflow.list.${key}`));
      const menu = t('workflow.list.rowMenu', { name });

      expect(
        within(row(name))
          .getAllByRole('button')
          .map((each) => each.getAttribute('aria-label') ?? each.textContent)
          .slice(-2),
      ).toEqual([t(`workflow.list.${primary}`), menu]);
      expect(await openMenuOf(user, name)).toEqual(words);
      await user.keyboard('{Escape}');

      await user.pointer({ keys: '[MouseRight]', target: row(name) });
      const context = await screen.findByRole('menu', { name: menu });
      expect(
        within(context)
          .getAllByRole('menuitem')
          .map((item) => item.textContent),
      ).toEqual(words);
    },
  );

  it('says how long ago the last run started, and nothing of one that did not start', async () => {
    const startedAt = new Date(Date.now() - 2 * 3_600_000 - 1_000).toISOString();
    show({
      items: [
        aSummary('ran', { lastRun: { id: 'r1', status: 'failed', startedAt } }),
        aSummary('queued', { lastRun: { id: 'r2', status: 'queued', startedAt: null } }),
      ],
    });
    await screen.findByRole('table');

    expect(within(row('ran')).getByText('2 hr. ago')).toHaveAttribute('dateTime', startedAt);
    expect(row('queued').querySelector('time')).toBeNull();
  });

  it('offers the models and the runs where there is a screen of them to open — S-269', async () => {
    aWorkflowsBackend({ items: FOUR });
    const onTemplates = vi.fn();
    const onOpenRuns = vi.fn();
    const props = { onSave, onOpenRun, onEdit };
    const view = render(<WorkflowsScreen {...props} />);
    const user = userEvent.setup();

    await user.click(await screen.findByRole('button', { name: t('workflow.list.new') }));
    const way = (key: string) =>
      screen.queryByRole('menuitem', { name: t(`workflow.newMenu.${key}`) });
    expect(way('blank')).toHaveAccessibleDescription(t('workflow.newMenu.blankHint'));
    expect(way('import')).toHaveAccessibleDescription(t('workflow.newMenu.importHint'));
    expect(way('template')).toBeNull();
    view.unmount();

    render(<WorkflowsScreen {...props} onTemplates={onTemplates} onOpenRuns={onOpenRuns} />);
    await startBy(user, 'workflow.newMenu.template');
    expect(onTemplates).toHaveBeenCalledTimes(1);
    await fromTheBar(user, 'workflow.list.allRuns');
    expect(onOpenRuns).toHaveBeenCalledTimes(1);
  });

  it('while paused, says so with the way back, and its menu offers no second pause — S-270', async () => {
    aWorkflowsBackend({ items: FOUR, paused: true, held: 2 });
    const view = render(<WorkflowsScreen onSave={onSave} onOpenRun={onOpenRun} />);

    expect(
      await screen.findByRole('button', { name: t('workflow.switch.resume', { held: 2 }) }),
    ).toBeVisible();
    // Nothing is left to offer: no menu at all.
    expect(screen.queryByRole('button', { name: t('workflow.list.more') })).toBeNull();
    expect(await axe(view.container)).toHaveNoViolations();
  });
});

describe('a selection of workflows — plan 32, S-274', () => {
  const bar = (count: number) =>
    screen.queryByRole('toolbar', { name: t('workflow.selection.label', { count }) });
  const everyone = () => screen.getByRole('checkbox', { name: t('workflow.list.select') });

  it('brings its bar only while something is selected, and "select all" goes both ways', async () => {
    const { user } = show();
    await screen.findByRole('table');
    expect(screen.queryByRole('toolbar')).toBeNull();

    await select(user, 'pending-one');
    expect(bar(1)).toBeVisible();
    expect(everyone()).toBePartiallyChecked();
    await user.click(everyone());
    expect(bar(4)).toBeVisible();
    expect(everyone()).toBeChecked();
    await user.click(everyone());
    expect(screen.queryByRole('toolbar')).toBeNull();

    await select(user, 'active-one');
    await user.keyboard('{Shift>}');
    await select(user, 'inactive-one');
    await user.keyboard('{/Shift}');
    expect(bar(3)).toBeVisible();
    await user.click(button(t('workflow.selection.clear')));
    expect(screen.queryByRole('toolbar')).toBeNull();
  });

  it('counts and exports only what the list still shows, when one is deleted elsewhere', async () => {
    const { backend, user } = show();
    await screen.findByRole('table');
    await select(user, 'active-one');
    await select(user, 'pending-one');

    // Another device deleted `pending-one`: the next read of the list comes without it.
    backend.answer('get', '/workflows', () =>
      Promise.resolve({
        items: FOUR.filter((each) => each.id !== 'pending-one'),
        paused: false,
        held: 0,
      }),
    );
    await choose(user, 'active-one', t('workflow.list.deactivate'));
    await waitFor(() => {
      expect(bar(1)).toBeVisible();
    });
    await user.click(button(t('workflow.selection.export')));
    await waitFor(() => {
      expect(backend.bodies('bytes', '/workflows/export')).toEqual([{ ids: ['active-one'] }]);
    });
  });
});

describe('deleting from the list — plan 32, D-85', () => {
  const remove = t('workflow.list.delete');
  const confirm = (dialog: HTMLElement) =>
    within(dialog).getByRole('button', { name: t('workflow.delete.confirm') });

  it('asks first, with the focus on the way out, and deletes nothing when kept — S-271', async () => {
    const { backend, user } = show();
    await screen.findByRole('table');

    await choose(user, 'active-one', remove);
    const dialog = await screen.findByRole('dialog', {
      name: t('workflow.delete.titleOne', { name: 'active-one' }),
    });
    expect(within(dialog).getByText(t('workflow.delete.description'))).toBeVisible();
    const keep = within(dialog).getByRole('button', { name: t('workflow.delete.keep') });
    await waitFor(() => {
      expect(keep).toHaveFocus();
    });
    await user.keyboard('{Enter}');
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });
    expect(backend.bodies('delete', '/workflows/active-one')).toEqual([]);
  });

  it('deletes one, once however many clicks, and reads the list again — S-271, S-273', async () => {
    const { backend, user } = show();
    await screen.findByRole('table');
    let done: () => void = () => undefined;
    backend.answer(
      'delete',
      '/workflows/active-one',
      () =>
        new Promise((resolve) => {
          done = () => {
            resolve(undefined);
          };
        }),
    );

    await choose(user, 'active-one', remove);
    const dialog = await screen.findByRole('dialog');
    await user.click(confirm(dialog));
    const pending = await within(dialog).findByRole('button', {
      name: t('workflow.delete.pending'),
    });
    expect(pending).toBeDisabled();
    // Neither a second click nor `Esc` does anything to a request on its way.
    await user.click(pending);
    await user.keyboard('{Escape}');
    expect(screen.getByRole('dialog')).toBeVisible();

    backend.answer('get', '/workflows', () =>
      Promise.resolve({ items: FOUR.slice(1), paused: false, held: 0 }),
    );
    done();
    await waitFor(() => {
      expect(screen.queryByRole('rowheader', { name: 'active-one' })).toBeNull();
    });
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(backend.bodies('delete', '/workflows/active-one')).toHaveLength(1);
  });

  it('deletes a selection, names the one refused and why, and forgets it at the next one — S-272', async () => {
    const { backend, user } = show();
    backend.answer('delete', '/workflows/pending-one', () =>
      Promise.reject(aRefusal('WORKFLOW_NOT_FOUND', 'workflow.error.notFound')),
    );
    await screen.findByRole('table');
    await select(user, 'active-one');
    await select(user, 'pending-one');
    await user.click(button(t('workflow.selection.delete')));

    const dialog = await screen.findByRole('dialog', {
      name: t('workflow.delete.titleMany', { count: 2 }),
    });
    expect(
      within(within(dialog).getByRole('list', { name: t('workflow.delete.list') }))
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['active-one', 'pending-one']);
    await user.click(confirm(dialog));

    const refused = t('workflow.delete.refused', {
      name: 'pending-one',
      reason: t('workflow.error.notFound'),
    });
    const alert = await screen.findByRole('alert');
    expect(
      within(alert)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual([refused]);
    expect(backend.bodies('delete', '/workflows/active-one')).toHaveLength(1);

    await choose(user, 'inactive-one', remove);
    expect(screen.queryByText(refused)).toBeNull();
  });
});

describe('the assistant from the list — plan 41, F3', () => {
  const REVIEW = 'the review';
  const DESCRIPTION = 'the description';

  it('offers describing only where there is an assistant, and reviews an activation with it — S-67, S-95', async () => {
    aWorkflowsBackend({
      items: [aSummary('wf-1', { name: 'one', activeVersion: null })],
      details: { 'wf-1': aDetail('wf-1', aVersion(1, PLAIN_TEXT)) },
    });
    const review = vi.fn(() => <p>{REVIEW}</p>);
    const user = userEvent.setup();
    render(
      <WorkflowsScreen
        onSave={onSave}
        onOpenRun={onOpenRun}
        onEdit={onEdit}
        assistant={{
          describe: ({ onClose }) => <button onClick={onClose}>{DESCRIPTION}</button>,
          review,
        }}
      />,
    );
    await startBy(user, 'workflow.newMenu.describe');
    await user.click(screen.getByRole('button', { name: DESCRIPTION }));
    expect(screen.queryByRole('button', { name: DESCRIPTION })).toBeNull();

    await user.click(screen.getByRole('button', { name: t('workflow.list.activate') }));
    expect(await screen.findByText(REVIEW)).toBeVisible();
    expect(review).toHaveBeenCalledWith({ workflowId: 'wf-1', version: 1, text: PLAIN_TEXT });
  });

  it('has no way to describe without one', async () => {
    const { user } = show();
    await user.click(await screen.findByRole('button', { name: t('workflow.list.new') }));
    expect(screen.queryByRole('menuitem', { name: t('workflow.newMenu.describe') })).toBeNull();
  });
});
