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
    await user.click(
      within(pending.closest('tr') as HTMLElement).getByRole('button', {
        name: t('workflow.list.edit'),
      }),
    );
    expect(onEdit).toHaveBeenCalledWith('pending-one');
  });

  it('offers no editor where the screen has none to open', async () => {
    show();
    await screen.findByRole('rowheader', { name: 'pending-one' });
    expect(screen.queryByRole('button', { name: t('workflow.list.edit') })).toBeNull();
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

  it('asks before pausing everything, says how many runs it pauses, and resumes at once — S-193', async () => {
    const { backend, user } = show({
      items: FOUR,
      held: 4,
      runs: [aRunWith('r1', 'running'), aRunWith('r2', 'waiting'), aRunWith('r3', 'succeeded')],
    });

    await user.click(await screen.findByRole('button', { name: t('workflow.switch.pause') }));
    const dialog = await screen.findByRole('dialog', { name: t('workflow.switch.title') });
    expect(
      await within(dialog).findByText(t('workflow.switch.description', { count: 2 })),
    ).toBeVisible();
    await user.click(within(dialog).getByRole('button', { name: t('workflow.switch.cancel') }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(backend.bodies('put', '/workflows/pause')).toEqual([]);

    await user.click(button(t('workflow.switch.pause')));
    await user.click(
      within(await screen.findByRole('dialog')).getByRole('button', {
        name: t('workflow.switch.confirm'),
      }),
    );
    const resume = await screen.findByRole('button', {
      name: t('workflow.switch.resume', { held: 4 }),
    });
    expect(resume).toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByRole('dialog')).toBeNull();

    await user.click(resume);
    expect(await screen.findByRole('button', { name: t('workflow.switch.pause') })).toBeVisible();
    expect(backend.bodies('put', '/workflows/pause')).toEqual([
      { paused: true },
      { paused: false },
    ]);
  });

  it('holds the confirmation of the switch while it is being applied — S-193', async () => {
    const { backend, user } = show();
    backend.answer('put', '/workflows/pause', inFlight());

    await user.click(await screen.findByRole('button', { name: t('workflow.switch.pause') }));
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

    expect(button(t('workflow.list.exportSelected', { count: 0 }))).toBeDisabled();
    await user.click(within(row('active-one')).getByRole('checkbox'));
    await user.click(within(row('pending-one')).getByRole('checkbox'));
    await user.click(within(row('invalid-one')).getByRole('checkbox'));
    await user.click(within(row('invalid-one')).getByRole('checkbox'));
    await user.click(button(t('workflow.list.exportSelected', { count: 2 })));
    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(expect.any(Blob), 'workflows.zip');
    });
    expect(backend.bodies('bytes', '/workflows/export')).toEqual([
      { ids: ['active-one', 'pending-one'] },
    ]);

    await user.click(
      within(row('inactive-one')).getByRole('button', { name: t('workflow.list.export') }),
    );
    await waitFor(() => {
      expect(onSave).toHaveBeenLastCalledWith(expect.any(Blob), 'review.yaml');
    });

    await user.click(
      within(row('active-one')).getByRole('button', { name: t('workflow.list.deactivate') }),
    );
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

      await user.click(within(row(name)).getByRole('button', { name: t(action) }));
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

    await user.click(within(row('active-one')).getByRole('checkbox'));
    await user.click(button(t('workflow.list.exportSelected', { count: 1 })));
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

  it('opens the import on the paste tab for "New", on upload for "Import" — S-191', async () => {
    const { user } = show();
    await screen.findByRole('table');

    await user.click(button(t('workflow.list.new')));
    const pasted = await screen.findByRole('dialog', { name: t('workflow.import.title') });
    expect(within(pasted).getByRole('tab', { name: t('workflow.import.paste') })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(within(pasted).getByRole('button', { name: t('workflow.import.cancel') }));

    await user.click(button(t('workflow.list.import')));
    expect(
      within(await screen.findByRole('dialog')).getByRole('tab', {
        name: t('workflow.import.upload'),
      }),
    ).toHaveAttribute('aria-selected', 'true');
  });

  it('opens the save into a folder named after the workflow', async () => {
    const { user } = show();
    await screen.findByRole('table');

    await user.click(
      within(row('pending-one')).getByRole('button', { name: t('workflow.list.exportTo') }),
    );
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
    await user.click(
      within(row('pending-one')).getByRole('button', { name: t('workflow.list.run') }),
    );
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
    expect(screen.getByRole('button', { name: pt('workflow.switch.pause') })).toBeVisible();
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

    await user.click(button(t('workflow.list.new')));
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
    await user.click(await screen.findByRole('button', { name: t('workflow.list.new') }));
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
    await user.click(await screen.findByRole('button', { name: t('workflow.list.new') }));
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
    await user.click(await screen.findByRole('button', { name: t('workflow.list.new') }));
    let dialog = await screen.findByRole('dialog', { name: t('workflow.create.title') });
    await user.click(within(dialog).getByRole('button', { name: t('workflow.create.cancel') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    await user.click(button(t('workflow.list.new')));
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
    await user.click(await screen.findByRole('button', { name: pt('workflow.list.new') }));
    const dialog = await screen.findByRole('dialog', { name: pt('workflow.create.title') });
    expect(within(dialog).getByLabelText(pt('workflow.create.name'))).toHaveValue('Novo workflow');
    expect(await axe(view.baseElement)).toHaveNoViolations();
  });
});
