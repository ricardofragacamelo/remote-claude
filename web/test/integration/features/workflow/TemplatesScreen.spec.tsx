import { afterEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { WorkflowTemplate } from '@remote-claude/contracts';

import { TemplatesScreen } from '@/features/workflow';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { DEFAULTS, MODELS } from '../../../support/claude-settings';
import { anEngineList } from '../../../support/engines';
import { render, translator } from '../../../support/render';

const t = translator('en');
const FOLDER = '/srv/app';

/** The three models of the product, as `GET /workflow-templates` answers them (S-177). */
function aTemplate(id: string, overrides: Partial<WorkflowTemplate> = {}): WorkflowTemplate {
  return {
    id,
    titleKey: `workflow.template.${id}Title`,
    descriptionKey: `workflow.template.${id}Description`,
    inputs: [],
    available: true,
    budgetRequired: true,
    ...overrides,
  };
}

const TEMPLATES = [
  aTemplate('batches', {
    inputs: [
      { name: 'spec', type: 'path', labelKey: 'workflow.template.inputSpec', required: true },
      { name: 'batches', type: 'list', labelKey: 'workflow.template.inputBatches', required: true },
      {
        name: 'verify',
        type: 'text',
        labelKey: 'workflow.template.inputVerify',
        required: false,
        defaultValue: 'npm test',
      },
    ],
  }),
  aTemplate('untilDone'),
  aTemplate('workItem', { available: false }),
];

/** The backend of the screen: the models, the folders, the locator, and what a run answers. */
function backend(
  options: {
    readonly budgetRequired?: boolean;
    readonly extra?: readonly WorkflowTemplate[];
    readonly start?: () => Promise<unknown>;
  } = {},
) {
  const posts: { path: string; body: unknown; headers: Record<string, string> }[] = [];
  vi.spyOn(api, 'get').mockImplementation(((path: string) => {
    if (path === '/workflow-templates') {
      return Promise.resolve({
        templates: [...TEMPLATES, ...(options.extra ?? [])].map((template) => ({
          ...template,
          budgetRequired: options.budgetRequired ?? true,
        })),
      });
    }
    if (path === '/workspaces/open-folders') {
      return Promise.resolve({
        folders: [{ path: FOLDER, rootLabel: 'srv', state: 'available' }],
      });
    }
    if (path === '/workspaces/recent') {
      return Promise.resolve({ folders: [] });
    }
    if (path === '/engines') {
      return Promise.resolve(anEngineList());
    }
    if (path.startsWith('/engines/claude/models')) {
      return Promise.resolve({ version: null, models: MODELS, permissionModes: [] });
    }
    if (path.startsWith('/engines/claude/defaults')) {
      return Promise.resolve(DEFAULTS);
    }
    if (path.startsWith('/search/files?')) {
      const folder = new URLSearchParams(path.split('?')[1]).get('folder');
      return Promise.resolve({
        entries:
          folder === FOLDER
            ? [
                { path: 'docs/spec.md', kind: 'file', positions: [] },
                { path: 'docs', kind: 'dir', positions: [] },
              ]
            : [],
        truncated: null,
      });
    }
    return new Promise(() => undefined);
  }) as never);
  vi.spyOn(api, 'post').mockImplementation(((
    path: string,
    body: unknown,
    request: { headers?: Record<string, string> } = {},
  ) => {
    posts.push({ path, body, headers: request.headers ?? {} });
    if (path.endsWith('/customize')) {
      return Promise.resolve({ id: 'wf-new', name: 'Batches' });
    }
    return options.start?.() ?? Promise.resolve({ runId: 'run-7', held: false });
  }) as never);
  return { posts };
}

function mount(options: Parameters<typeof backend>[0] = {}, locale: 'en' | 'pt-BR' = 'en') {
  const server = backend(options);
  const onStarted = vi.fn();
  const onCustomized = vi.fn();
  const view = render(
    <TemplatesScreen onStarted={onStarted} onCustomized={onCustomized} />,
    locale,
  );
  return { ...server, onStarted, onCustomized, view, user: userEvent.setup() };
}

/** Chooses the model [id] and waits for its form. */
async function choose(user: ReturnType<typeof userEvent.setup>, id: string): Promise<HTMLElement> {
  await user.click(
    await screen.findByRole('button', {
      name: new RegExp(`^${t(`workflow.template.${id}Title`)}`),
    }),
  );
  return screen.getByRole('form', { name: t(`workflow.template.${id}Title`) });
}

/** Picks the folder the run works in. */
async function pickFolder(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const folder = screen.getByRole('combobox', { name: t('workflow.runForm.folder') });
  await within(folder).findByRole('option', { name: FOLDER });
  await user.selectOptions(folder, FOLDER);
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe('run a model — plan 34, B-30', () => {
  it('lists the three models, and choosing one shows the form drawn from its inputs — S-177', async () => {
    const { user } = mount();

    const list = await screen.findByRole('list', { name: t('workflow.templates.label') });
    expect(within(list).getAllByRole('button')).toHaveLength(3);
    expect(screen.getByText(t('workflow.templates.choose'))).toBeInTheDocument();
    // The model the engine cannot run says so, and cannot run.
    expect(screen.getByText(t('workflow.templates.unavailable'))).toBeInTheDocument();

    const form = await choose(user, 'batches');
    expect(
      within(form).getByLabelText(
        t('workflow.run.required', { label: t('workflow.template.inputSpec') }),
      ),
    ).toBeInTheDocument();
    expect(within(form).getByLabelText(t('workflow.template.inputVerify'))).toHaveValue('npm test');
    expect(
      within(form).getByRole('button', { name: t('workflow.listField.add') }),
    ).toBeInTheDocument();

    await choose(user, 'workItem');
    expect(screen.getByRole('button', { name: t('workflow.runForm.run') })).toBeDisabled();
  });

  it('says when to use each model, and lists one it does not know without that — S-228', async () => {
    mount({ extra: [aTemplate('untilDone', { id: 'newer' })] });

    const list = await screen.findByRole('list', { name: t('workflow.templates.label') });
    const cards = within(list).getAllByRole('button');
    expect(cards[0]).toHaveTextContent(t('workflow.templates.whenBatches'));
    expect(cards[1]).toHaveTextContent(t('workflow.templates.whenUntilDone'));
    expect(cards[2]).toHaveTextContent(t('workflow.templates.whenWorkItem'));
    expect(cards[3]).toHaveTextContent(t('workflow.template.untilDoneTitle'));
    expect(cards[3]).not.toHaveTextContent(t('workflow.templates.whenUntilDone'));
  });

  it('suggests the spec from the folder chosen, and only after one is — S-178', async () => {
    const { user } = mount();
    const form = await choose(user, 'batches');
    const spec = within(form).getByLabelText(
      t('workflow.run.required', { label: t('workflow.template.inputSpec') }),
    );

    expect(spec).toBeDisabled();
    expect(screen.getByText(t('workflow.runForm.chooseFolderFirst'))).toBeInTheDocument();
    await pickFolder(user);
    expect(spec).toBeEnabled();
    await user.type(spec, 'spec');
    const list = document.getElementById(spec.getAttribute('list') ?? '');
    const folder = screen.getByRole('combobox', { name: t('workflow.runForm.folder') });
    await waitFor(() => {
      expect([...(list?.querySelectorAll('option') ?? [])].map((option) => option.value)).toEqual([
        'docs/spec.md',
        'docs',
      ]);
    });
    await user.selectOptions(folder, '');
    expect(spec).toBeDisabled();
  });

  it('stays, saying so, when the global switch holds the run — S-228', async () => {
    const { user, onStarted } = mount({
      start: () => Promise.resolve({ runId: null, held: true }),
    });
    await choose(user, 'untilDone');
    await pickFolder(user);
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.run') }));

    expect(await screen.findByRole('status')).toHaveTextContent(t('workflow.run.held'));
    expect(onStarted).not.toHaveBeenCalled();
  });

  it('sends the form once, with one key, however many clicks — and a field refused is marked and focused — S-179', async () => {
    let fail: (error: AppError) => void = () => undefined;
    const { user, posts } = mount({
      start: () =>
        new Promise((_, reject) => {
          fail = reject;
        }),
    });
    const form = await choose(user, 'batches');
    await pickFolder(user);
    await user.type(
      within(form).getByPlaceholderText(t('workflow.listField.addPlaceholder')),
      'a{Enter}',
    );
    const run = screen.getByRole('button', { name: t('workflow.runForm.run') });

    await user.click(run);
    expect(screen.getByRole('button', { name: t('workflow.runForm.starting') })).toBeDisabled();
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.starting') }));
    expect(posts.filter((post) => post.path.endsWith('/runs'))).toHaveLength(1);
    expect(posts[0]).toMatchObject({
      path: '/workflow-templates/batches/runs',
      body: {
        inputs: { batches: ['a'], verify: 'npm test' },
        workspace: FOLDER,
        autonomy: 'balanced',
        commit: 'perItem',
      },
    });
    const key = posts[0]?.headers['Idempotency-Key'];
    expect(key).toMatch(/.+/);

    fail(
      new AppError('INVALID_INPUT', 'common.error.invalidInput', 'trace', {}, [
        { field: 'inputs.spec', rule: 'required' },
        { field: 'timeout', rule: 'durationInvalid' },
        { field: 'batches', rule: 'maxItems' },
      ]),
    );
    const problem = await screen.findByText(t('workflow.runRule.required'));
    const spec = within(form).getByLabelText(
      t('workflow.run.required', { label: t('workflow.template.inputSpec') }),
    );
    expect(spec).toHaveAttribute('aria-invalid', 'true');
    expect(problem).toBeInTheDocument();
    // A rule this build has no words of its own for is said generically.
    expect(screen.getByText(t('workflow.runRule.type'))).toBeInTheDocument();
    // An input named without its prefix is marked too.
    expect(screen.getByText(t('workflow.runRule.maxItems'))).toBeInTheDocument();
    await waitFor(() => {
      expect(spec).toHaveFocus();
    });

    // The same form again: the same key — the backend answers the same run.
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.run') }));
    expect(posts.at(-1)?.headers['Idempotency-Key']).toBe(key);
    fail(new AppError('NETWORK_UNREACHABLE', 'common.error.network', 'trace'));
    await screen.findByRole('alert');
    // A form changed since: a new key.
    await user.type(spec, 'docs/spec.md');
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.run') }));
    expect(posts.at(-1)?.headers['Idempotency-Key']).not.toBe(key);
  });

  it('says what each profile means, and asks for a budget only when the engine reports cost — S-180', async () => {
    const first = mount();
    let form = await choose(first.user, 'untilDone');
    expect(within(form).getByLabelText(t('workflow.runForm.budget'))).toBeInTheDocument();
    expect(screen.getByText(t('workflow.autonomy.balancedMeaning'))).toBeInTheDocument();
    await first.user.selectOptions(
      within(form).getByLabelText(t('workflow.runForm.autonomy')),
      'autonomous',
    );
    expect(screen.getByText(t('workflow.autonomy.autonomousMeaning'))).toBeInTheDocument();
    first.view.unmount();
    vi.restoreAllMocks();

    const second = mount({ budgetRequired: false });
    form = await choose(second.user, 'untilDone');
    expect(within(form).queryByLabelText(t('workflow.runForm.budget'))).toBeNull();
  });

  it('starts the run and opens it, with every field it was given', async () => {
    const { user, posts, onStarted } = mount();
    const form = await choose(user, 'untilDone');
    await pickFolder(user);
    await user.type(within(form).getByLabelText(t('workflow.runForm.budget')), '2.5');
    await user.click(within(form).getByLabelText(t('workflow.runForm.timeout')));
    await user.type(within(form).getByLabelText(t('workflow.runForm.timeout')), '2h');
    await user.selectOptions(within(form).getByLabelText(t('workflow.runForm.commit')), 'atEnd');
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.run') }));

    await waitFor(() => {
      expect(onStarted).toHaveBeenCalledWith('run-7');
    });
    expect(posts[0]?.body).toEqual({
      inputs: {},
      workspace: FOLDER,
      autonomy: 'balanced',
      commit: 'atEnd',
      budgetUsd: 2.5,
      timeout: '2h',
    });
  });

  it('runs as the agent chosen — engine, model and effort —, and leaves the defaults out (ADR-034)', async () => {
    const { user, posts, onStarted } = mount();
    const form = await choose(user, 'untilDone');
    await pickFolder(user);
    const engine = within(form).getByRole('combobox', { name: t('workflowEditor.agent.engine') });
    await within(engine).findByRole('option', { name: 'Claude' });
    await user.selectOptions(engine, 'claude');
    const model = within(form).getByRole('combobox', { name: t('workflowEditor.agent.model') });
    await within(model).findByRole('option', { name: 'Sonnet' });
    await user.selectOptions(model, 'sonnet');
    await user.selectOptions(
      within(form).getByRole('combobox', { name: t('workflowEditor.agent.effort') }),
      'low',
    );
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.run') }));

    await waitFor(() => {
      expect(onStarted).toHaveBeenCalledWith('run-7');
    });
    expect(posts[0]?.body).toMatchObject({ engine: 'claude', model: 'sonnet', effort: 'low' });
  });

  it.each([
    ['', undefined],
    ['0', 0],
  ])(
    'leaves an empty budget out, and sends a wrong one for the backend to refuse: "%s" — plan 32, S-262, S-264',
    async (written, sent) => {
      const { user, posts } = mount();
      const form = await choose(user, 'untilDone');
      await pickFolder(user);
      const budget = within(form).getByLabelText(t('workflow.runForm.budget'));
      expect(budget).toHaveAttribute('placeholder', t('workflow.runForm.budgetEmpty'));
      fireEvent.change(budget, { target: { value: written } });
      await user.click(screen.getByRole('button', { name: t('workflow.runForm.run') }));

      await waitFor(() => {
        expect(posts).toHaveLength(1);
      });
      const body = posts[0]?.body as Record<string, unknown>;
      expect(body['budgetUsd']).toBe(sent);
      expect(body).not.toHaveProperty('timeout');
    },
  );

  it('never sends a negative budget: the field itself holds the form — plan 32, S-264', async () => {
    const { user, posts } = mount();
    const form = await choose(user, 'untilDone');
    await pickFolder(user);
    const budget = within(form).getByLabelText(t('workflow.runForm.budget'));
    fireEvent.change(budget, { target: { value: '-5' } });
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.run') }));

    expect(budget).toBeInvalid();
    expect(posts).toEqual([]);
  });

  it('customizes the model into a workflow of the person’s, in their words — B-29', async () => {
    const { user, posts, onCustomized } = mount({}, 'pt-BR');
    const pt = translator('pt-BR');
    await user.click(
      await screen.findByRole('button', {
        name: new RegExp(`^${pt('workflow.template.batchesTitle')}`),
      }),
    );
    await pickFolderIn(user, pt('workflow.runForm.folder'));
    await user.click(screen.getByRole('button', { name: pt('workflow.runForm.customize') }));

    await waitFor(() => {
      expect(onCustomized).toHaveBeenCalledWith('wf-new');
    });
    const body = posts.at(-1)?.body as { texts: Record<string, string>; inputs?: unknown };
    expect(posts.at(-1)?.path).toBe('/workflow-templates/batches/customize');
    expect(body.inputs).toBeUndefined();
    expect(body.texts['workflow.template.batchesTitle']).toBe(pt('workflow.template.batchesTitle'));
  });

  it('keeps the list of batches as written: added, renamed, moved and removed', async () => {
    const { user, posts } = mount();
    const form = await choose(user, 'batches');
    await pickFolder(user);
    const verify = within(form).getByLabelText(t('workflow.template.inputVerify'));
    await user.clear(verify);
    await user.type(verify, 'pnpm test');
    const add = within(form).getByPlaceholderText(t('workflow.listField.addPlaceholder'));
    await user.type(add, 'one{Enter}');
    await user.type(add, 'two');
    await user.click(within(form).getByRole('button', { name: t('workflow.listField.add') }));
    await user.type(add, 'three{Enter}');
    await user.click(
      within(form).getByRole('button', { name: t('workflow.listField.up', { number: 3 }) }),
    );
    await user.click(
      within(form).getByRole('button', { name: t('workflow.listField.remove', { number: 1 }) }),
    );
    const first = within(form).getByLabelText(t('workflow.listField.item', { number: 1 }));
    await user.clear(first);
    await user.type(first, 'third');
    await user.click(
      within(form).getByRole('button', { name: t('workflow.listField.down', { number: 1 }) }),
    );
    await user.click(screen.getByRole('button', { name: t('workflow.runForm.run') }));

    expect((posts[0]?.body as { inputs: { batches: string[] } }).inputs).toEqual({
      batches: ['two', 'third'],
      verify: 'pnpm test',
    });
  });

  it('reads the models again after it could not', async () => {
    let calls = 0;
    vi.spyOn(api, 'get').mockImplementation(((path: string) => {
      calls += 1;
      return path === '/workflow-templates' && calls === 1
        ? Promise.reject(new AppError('NETWORK_UNREACHABLE', 'common.error.network', 'trace'))
        : Promise.resolve({ templates: TEMPLATES });
    }) as never);
    const user = userEvent.setup();
    render(<TemplatesScreen onStarted={vi.fn()} onCustomized={vi.fn()} />);

    await user.click(await screen.findByRole('button', { name: t('common.action.retry') }));
    expect(
      await screen.findByRole('list', { name: t('workflow.templates.label') }),
    ).toBeInTheDocument();
  });

  it('has no accessibility violation, with a form open', async () => {
    const { user, view } = mount();
    await choose(user, 'batches');

    expect(await axe(view.container)).toHaveNoViolations();
  });
});

/** Picks the folder by the label of its field, in the language of the screen. */
async function pickFolderIn(user: ReturnType<typeof userEvent.setup>, label: string) {
  const folder = screen.getByRole('combobox', { name: label });
  await within(folder).findByRole('option', { name: FOLDER });
  await user.selectOptions(folder, FOLDER);
}
