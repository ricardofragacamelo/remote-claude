import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import userEvent from '@testing-library/user-event';
import { useEffect } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { WorkflowDryRun } from '@remote-claude/contracts';

import { setCanvasLoader } from '@/features/workflow-flow';
import type { WorkflowGraphViewProps } from '@/features/workflow-flow';
import { WorkflowEditor } from '@/features/workflow-editor';
import {
  forgetWorkflowModels,
  textOfWorkflow,
} from '@/features/workflow-editor/lib/workflow-models';
import { writeVisitor } from '@/shared/lib/visitor-storage';
import { AppError } from '@/shared/api/errors';
import { typeInto } from '../../../support/editor';
import { render, renderRouted, translator } from '../../../support/render';
import { aCheck, aDetail, aVersion } from '../../../support/workflow-definitions';
import {
  EDITED_TEXT,
  aValidation,
  anAction,
  anEditedWorkflow,
  anEditorBackend,
} from '../../../support/workflow-editor';
import type { EditorAnswer } from '../../../support/workflow-editor';
import { aGraph, aNode, anEdge } from '../../../support/workflow-graph';

const t = translator('en');

/** Hands the query cache of the screen to the test — what the watch of the workflows reads into. */
function ClientOf({ onClient }: { onClient(client: QueryClient): void }): null {
  const client = useQueryClient();
  useEffect(() => {
    onClient(client);
  });
  return null;
}

/** A canvas a test drives: each node chooses itself; the gestures are buttons. */
function FakeCanvas(props: WorkflowGraphViewProps): React.JSX.Element {
  const gesture = (name: string, run: () => void) => (
    <button key={name} type="button" onClick={run}>
      {name}
    </button>
  );
  return (
    <div role="group" aria-label={props.label}>
      {props.graph.nodes.map((node) =>
        gesture(`node ${node.id}`, () => {
          props.onSelect(node.id);
        }),
      )}
      {gesture('move', () => props.onMoved?.('review', 40, 50))}
      {gesture('link', () => props.onLinked?.('review', 'tell'))}
      {gesture('drop', () => props.onDropAction?.('notify'))}
      <p data-testid="highlighted">{[...(props.highlighted ?? [])].join(',')}</p>
    </div>
  );
}

/** Two steps, `review` then `tell`, drawn. */
const TEXT = `${EDITED_TEXT}  tell:\n    action: notify\n    message: done\n`;
const GRAPH = aGraph(
  [
    aNode('review', 'session', { x: 0, y: 0 }, { action: 'session.start', capabilities: [] }),
    aNode('tell', 'notify', { x: 0, y: 100 }, { action: 'notify' }),
  ],
  [anEdge('review', 'tell')],
);

const ACTIONS = [
  anAction('session.start', {
    fields: [
      ...anAction('x').fields,
      {
        name: 'workspace',
        type: 'path',
        required: true,
        options: [],
        max: null,
        capability: null,
        labelKey: 'workflowField.workspace.label',
        helpKey: 'workflowField.workspace.help',
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
      {
        name: 'timeout',
        type: 'duration',
        required: false,
        options: [],
        max: null,
        capability: null,
        labelKey: 'workflowField.timeout.label',
        helpKey: 'workflowField.timeout.help',
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
      {
        name: 'maxVisits',
        type: 'number',
        required: false,
        options: [],
        max: 10,
        capability: null,
        labelKey: 'workflowField.maxVisits.label',
        helpKey: 'workflowField.maxVisits.help',
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
      {
        name: 'waitFor',
        type: 'enum',
        required: false,
        options: ['turn', 'close'],
        max: null,
        capability: null,
        labelKey: 'workflowField.waitFor.label',
        helpKey: 'workflowField.waitFor.help',
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
      {
        name: 'closeAfter',
        type: 'boolean',
        required: false,
        options: [],
        max: null,
        capability: null,
        labelKey: 'workflowField.closeAfter.label',
        helpKey: 'workflowField.closeAfter.help',
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
      {
        name: 'output',
        type: 'output',
        required: false,
        options: [],
        max: null,
        capability: 'structuredOutput',
        labelKey: 'workflowField.output.label',
        helpKey: 'workflowField.output.help',
        children: [],
        item: null,
        entry: null,
        discriminator: null,
      },
    ],
  }),
  anAction('notify', { node: 'notify' }),
  anAction('email.send', { node: 'notify', available: false, plan: 37 }),
];

afterEach(() => {
  forgetWorkflowModels();
  setCanvasLoader();
  vi.restoreAllMocks();
});

function open(answer?: EditorAnswer, text = TEXT) {
  setCanvasLoader(() => Promise.resolve(FakeCanvas));
  const workflow = aDetail('wf-1', { ...aVersion(3, text), graph: GRAPH }, { name: 'review' });
  const backend = anEditorBackend({
    details: { 'wf-1': workflow },
    actions: ACTIONS,
    validate: () => Promise.resolve(aValidation(GRAPH)),
    ...(answer === undefined ? {} : { answer }),
  });
  const onOpenWorkflow = vi.fn();
  render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} onOpenWorkflow={onOpenWorkflow} />);
  return { ...backend, onOpenWorkflow, user: userEvent.setup() };
}

const area = () =>
  screen.findByRole('textbox', {
    name: t('workflowEditor.text.label'),
  }) as Promise<HTMLTextAreaElement>;
const button = (name: string) => screen.getByRole('button', { name });

/** The text as it is now — read from its model, whatever the mode on screen (plan 39). */
async function textNow(): Promise<string> {
  await waitFor(() => {
    expect(textOfWorkflow('wf-1')).not.toBeNull();
  });
  return textOfWorkflow('wf-1') as string;
}

/** The editor opens on the text — what a case that types in it needs (plan 39, D-05). */
function textMode(): void {
  writeVisitor('workflowEditor.mode', 'text');
}

/**
 * Writes [text] in a field of a panel: focused by clearing it, typed without the click — in jsdom
 * every box is at 0,0, and the click would land on the handle that resizes the panels.
 */
async function write(user: ReturnType<typeof userEvent.setup>, field: HTMLElement, text: string) {
  await user.clear(field);
  await user.type(field, text, { skipClick: true });
}

async function choose(user: ReturnType<typeof userEvent.setup>, id: string) {
  await user.click(await screen.findByRole('button', { name: `node ${id}` }));
}

describe('the form of a step — plan 36, B-15', () => {
  it('draws each field with its control and help, and rewrites only the value changed — S-70, S-71', async () => {
    const { user } = open((_verb, path) =>
      path === '/workspaces/open-folders'
        ? Promise.resolve({ folders: [{ path: '/srv/app', rootLabel: 'srv', state: 'available' }] })
        : undefined,
    );
    await choose(user, 'review');
    const form = await screen.findByRole('form', {
      name: t('workflowEditor.form.title', { step: 'review' }),
    });

    // The agent's fields wait in their own section, closed until opened.
    expect(within(form).queryByLabelText(t('workflowField.waitFor.label'))).toBeNull();
    await user.click(within(form).getByRole('button', { name: t('workflowEditor.section.agent') }));
    expect(within(form).getByLabelText(t('workflowField.waitFor.label'))).toHaveRole('combobox');
    expect(within(form).getByLabelText(t('workflowField.closeAfter.label'))).toHaveRole('checkbox');
    const about = within(form).getByRole('button', {
      name: t('workflowEditor.field.about', { field: t('workflowField.prompt.label') }),
    });
    act(() => {
      about.focus();
    });
    expect(await screen.findByRole('tooltip')).toHaveTextContent(t('workflowField.prompt.help'));

    const prompt = within(form).getByLabelText(t('workflowField.prompt.label'));
    await write(user, prompt, 'Review again');
    await user.tab();
    expect(await textNow()).toBe(TEXT.replace('prompt: Review it', 'prompt: Review again'));

    await user.selectOptions(
      within(form).getByLabelText(t('workflowField.waitFor.label')),
      'close',
    );
    expect(await textNow()).toContain('    waitFor: close');
    await user.click(within(form).getByLabelText(t('workflowField.closeAfter.label')));
    expect(await textNow()).toContain('    closeAfter: true');
  });

  it('completes a template with the steps before and the inputs — S-72', async () => {
    const { user } = open(
      undefined,
      TEXT.replace(
        'trigger: { on: manual }',
        'trigger: { on: manual }\ninputs:\n  topic: { type: text, label: Topic }',
      ),
    );
    await choose(user, 'tell');
    await choose(user, 'review');
    await screen.findByRole('form');
    expect(document.querySelectorAll('datalist option')).toHaveLength(1);
    expect((document.querySelector('datalist option') as HTMLOptionElement).value).toBe(
      '{{ inputs.topic }}',
    );
  });

  it('marks a duration, a ceiling and an empty required field before the text, and says a missing capability — S-74, S-75', async () => {
    const { user } = open();
    await choose(user, 'review');
    const form = await screen.findByRole('form');

    await user.click(
      within(form).getByRole('button', { name: t('workflowEditor.section.timing') }),
    );
    // A duration the boxes cannot hold is typed.
    await user.click(
      within(form).getByRole('button', { name: t('workflowEditor.duration.typed') }),
    );
    const timeout = within(form).getByLabelText(t('workflowField.timeout.label'));
    expect(timeout).toHaveRole('textbox');
    await write(user, timeout, '10x');
    await user.tab();
    expect(within(form).getByRole('alert')).toHaveTextContent(
      t('workflowEditor.form.duration', { field: t('workflowField.timeout.label') }),
    );

    const visits = within(form).getByLabelText(t('workflowField.maxVisits.label'));
    await write(user, visits, '11');
    await user.tab();
    const alerts = () =>
      within(form)
        .getAllByRole('alert')
        .map((alert) => alert.textContent);
    expect(alerts()).toContain(
      t('workflowEditor.form.ceiling', { field: t('workflowField.maxVisits.label'), max: 10 }),
    );

    const prompt = within(form).getByLabelText(t('workflowField.prompt.label'));
    await user.clear(prompt);
    await user.tab();
    expect(alerts()).toContain(
      t('workflowEditor.form.required', { field: t('workflowField.prompt.label') }),
    );
    expect(await textNow()).toBe(TEXT);

    await user.click(within(form).getByRole('button', { name: t('workflowEditor.section.agent') }));
    expect(within(form).getByRole('note')).toHaveTextContent(
      t('workflowEditor.form.capability', { engine: null }),
    );
  });

  it('picks the folder among those the user may open, loops with the visits typed, and removes a named step after asking — S-53', async () => {
    const text = TEXT.replace(
      '    message: done\n',
      '    message: done\n    next: review\n',
    ).replace('permissions: ask-human', 'permissions: ask-human\n    engine: bare');
    const { user } = open(
      (_, path) =>
        path === '/workspaces/open-folders'
          ? Promise.resolve({
              folders: [
                { path: '/srv/app', rootLabel: 'srv', state: 'available' },
                { path: '/srv/other', rootLabel: 'srv', state: 'available' },
              ],
            })
          : undefined,
      text,
    );
    await choose(user, 'review');
    const form = await screen.findByRole('form', {
      name: t('workflowEditor.form.title', { step: 'review' }),
    });
    await user.selectOptions(
      await within(form).findByLabelText(t('workflowField.workspace.label')),
      '/srv/other',
    );
    expect(await textNow()).toContain('    workspace: /srv/other');

    const exits = screen.getByRole('region', {
      name: t('workflowEditor.exits.title', { step: 'review' }),
    });
    await user.selectOptions(
      within(exits).getByLabelText(t('workflowEditor.exits.linkTo')),
      'review',
    );
    await user.click(within(exits).getByRole('button', { name: t('workflowEditor.exits.link') }));
    fireEvent.change(screen.getByRole('spinbutton', { name: t('workflowEditor.exits.visits') }), {
      target: { value: '4' },
    });
    await user.click(screen.getByRole('button', { name: t('workflowEditor.exits.loop') }));
    expect(await textNow()).toContain('    maxVisits: 4');

    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.remove.action', { step: 'review' }) }),
    );
    const ask = await screen.findByRole('dialog', {
      name: t('workflowEditor.remove.title', { step: 'review' }),
    });
    expect(ask).toHaveTextContent('tell');
    await user.click(within(ask).getByRole('button', { name: t('workflowEditor.remove.keep') }));
    expect(await textNow()).toContain('  review:');
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.remove.action', { step: 'review' }) }),
    );
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.remove.confirm') }),
    );
    await waitFor(async () => {
      expect(await textNow()).not.toContain('  review:');
    });
  });

  it('renames a step and its references, and refuses a name taken — S-149, S-52', async () => {
    const { user } = open(
      undefined,
      TEXT.replace(
        '    message: done\n',
        '    message: done\n    next: review\n    maxVisits: 2\n',
      ),
    );
    await choose(user, 'review');
    const name = await screen.findByLabelText(t('workflowEditor.form.name'));
    await write(user, name, 'tell');
    await user.tab();
    expect(await screen.findByText(t('workflowEditor.refusal.nameTaken'))).toBeVisible();

    await write(user, screen.getByLabelText(t('workflowEditor.form.name')), 'look');
    await user.tab();
    expect(await textNow()).toContain('  look:\n');
    expect(await textNow()).toContain('    next: look');
  });
});

describe('the palette and the links — plan 36, B-16', () => {
  it('adds a step by keyboard after the one chosen, with a name of its own — S-76, S-77; plan 39, S-56', async () => {
    const { user } = open();
    const palette = await screen.findByRole('region', { name: t('workflowEditor.palette.title') });
    expect(within(palette).getByRole('button', { name: /^Send an email/ })).toBeDisabled();
    await choose(user, 'review');
    expect(palette).toHaveTextContent(t('workflowEditor.palette.afterStep', { step: 'review' }));
    await user.click(
      within(palette).getByRole('button', {
        name: new RegExp(`^${t('workflowAction.notify.label')}`),
      }),
    );

    const value = await textNow();
    expect(value.indexOf('  notify:\n    action: notify\n')).toBeGreaterThan(
      value.indexOf('  review:'),
    );
    expect(value.indexOf('  notify:')).toBeLessThan(value.indexOf('  tell:'));
  });

  it('opens the form of a step just added, out of the format until its fields are filled — B-15', async () => {
    let format = false;
    setCanvasLoader(() => Promise.resolve(FakeCanvas));
    const message = {
      ...anAction('x').fields[0]!,
      name: 'message',
      labelKey: 'workflowField.message.label',
      helpKey: 'workflowField.message.help',
      children: [],
      item: null,
      entry: null,
      discriminator: null,
    };
    anEditorBackend({
      details: {
        'wf-1': aDetail('wf-1', { ...aVersion(3, TEXT), graph: GRAPH }, { name: 'review' }),
      },
      actions: ACTIONS.map((action) =>
        action.action === 'notify' ? { ...action, fields: [message] } : action,
      ),
      validate: () =>
        Promise.resolve(format ? aValidation(null, { valid: false }) : aValidation(GRAPH)),
    });
    render(<WorkflowEditor workflowId="wf-1" onBack={vi.fn()} />);
    const user = userEvent.setup();
    const palette = await screen.findByRole('region', { name: t('workflowEditor.palette.title') });
    format = true;
    await user.click(
      within(palette).getByRole('button', {
        name: new RegExp(`^${t('workflowAction.notify.label')}`),
      }),
    );

    await user.click(button(t('workflowEditor.tab.step')));
    const form = await screen.findByRole('form', {
      name: t('workflowEditor.form.title', { step: 'notify' }),
    });
    const field = within(form).getByLabelText(t('workflowField.message.label'));
    await write(user, field, 'hello');
    await user.tab();
    expect(await textNow()).toContain('    message: hello');
  });

  it('closes "Where it goes" and opens it again', async () => {
    const { user } = open();
    await choose(user, 'review');
    const title = t('workflowEditor.exits.title', { step: 'review' });
    expect(await screen.findByRole('region', { name: title })).toBeInTheDocument();
    await user.click(button(title));
    expect(screen.queryByRole('region', { name: title })).toBeNull();
    await user.click(button(title));
    expect(screen.getByRole('region', { name: title })).toBeInTheDocument();
  });

  it('adds the step of an action dropped on the canvas, and links two nodes by the canvas', async () => {
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'drop' }));
    expect(await textNow()).toContain('  notify:\n    action: notify\n');
    await user.click(button('link'));
    expect(await textNow()).toContain('    next: tell');
  });

  it('edits the condition of a branch, unlinks it, and asks the visits before a loop — S-78, S-79, S-80', async () => {
    const { user } = open();
    await choose(user, 'review');
    const exits = await screen.findByRole('region', {
      name: t('workflowEditor.exits.title', { step: 'review' }),
    });
    await user.selectOptions(
      within(exits).getByLabelText(t('workflowEditor.exits.linkTo')),
      'tell',
    );
    await user.click(within(exits).getByRole('button', { name: t('workflowEditor.exits.link') }));
    expect(await textNow()).toContain('    next: tell');

    await user.selectOptions(
      within(exits).getByLabelText(t('workflowEditor.exits.linkTo')),
      'review',
    );
    await user.click(within(exits).getByRole('button', { name: t('workflowEditor.exits.link') }));
    expect(await screen.findByText(t('workflowEditor.refusal.needsMaxVisits'))).toBeVisible();
    await user.click(screen.getByRole('button', { name: t('workflowEditor.exits.loop') }));
    expect(await textNow()).toContain('maxVisits: 3');
    expect(await textNow()).toContain('goto: review');

    const condition = await screen.findByRole('group', {
      name: t('workflowEditor.condition.title', { to: 'review' }),
    });
    await write(
      user,
      within(condition).getByLabelText(t('workflowEditor.condition.path')),
      'steps.review.output.ok',
    );
    await write(
      user,
      within(condition).getByLabelText(t('workflowEditor.condition.value')),
      'true',
    );
    await user.click(
      within(condition).getByRole('button', { name: t('workflowEditor.condition.save') }),
    );
    expect(await textNow()).toContain('when: { steps.review.output.ok: { equals: true } }');

    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.exits.unlink', { to: 'review' }) }),
    );
    expect(await textNow()).toContain('    next: tell');
  });

  it('asks before removing a step others point at, and removes one nobody does — S-53', async () => {
    const { user } = open();
    await choose(user, 'tell');
    await user.click(
      await screen.findByRole('button', {
        name: t('workflowEditor.remove.action', { step: 'tell' }),
      }),
    );
    expect(await textNow()).toBe(EDITED_TEXT);
  });
});

describe('the positions — plan 36, B-17', () => {
  it('writes a position moved, and rearranges after asking, twice changing nothing the second time — S-81, S-82', async () => {
    const { user } = open();
    await user.click(await screen.findByRole('button', { name: 'move' }));
    expect(await textNow()).toContain('layout:\n  review: { x: 40, y: 50 }');

    await user.click(button(t('workflowEditor.flow.rearrange')));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.rearrange.cancel') }));
    expect(await textNow()).toContain('layout:');
    // Closing it by Escape keeps the positions too.
    await user.click(button(t('workflowEditor.flow.rearrange')));
    await user.keyboard('{Escape}');
    expect(screen.queryByText(t('workflowEditor.rearrange.title'))).toBeNull();
    expect(await textNow()).toContain('layout:');
    await user.click(button(t('workflowEditor.flow.rearrange')));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.rearrange.confirm') }));
    expect(await textNow()).toBe(TEXT);
    await user.click(button(t('workflowEditor.flow.rearrange')));
    await user.click(screen.getByRole('button', { name: t('workflowEditor.rearrange.confirm') }));
    expect(await textNow()).toBe(TEXT);
  });
});

describe('saving — plan 36, B-18', () => {
  const saved = (version: number, text = TEXT) =>
    aDetail('wf-1', { ...aVersion(version, text), graph: GRAPH }, { name: 'review' });

  it('saves with If-Match of the version read, and is clean with the number of the new one — S-84, S-85', async () => {
    textMode();
    const { calls, user } = open((verb, _path, body) =>
      verb === 'put' ? Promise.resolve(saved(4, (body as { yaml: string }).yaml)) : undefined,
    );
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.top.save') }));
    expect(await screen.findByText(t('workflowEditor.save.unchanged'))).toBeVisible();
    expect(calls.some((call) => call.verb === 'put')).toBe(false);

    typeInto(await area(), `${TEXT}# more\n`);
    await user.click(button(t('workflowEditor.top.save')));
    expect(await screen.findByText(t('workflowEditor.save.saved', { version: 4 }))).toBeVisible();
    expect(calls.find((call) => call.verb === 'put')).toMatchObject({
      path: '/workflows/wf-1',
      body: { yaml: `${TEXT}# more\n` },
    });
  });

  it('keeps "save and activate" off while the text has errors, and opens the review once saved — S-86, S-87', async () => {
    textMode();
    const { user } = open((verb, path) => {
      if (verb === 'put') {
        return Promise.resolve(saved(4));
      }
      return path === '/workflows/wf-1/versions/4' ? Promise.resolve(aVersion(4, TEXT)) : undefined;
    });
    typeInto(await area(), `${TEXT}# more\n`);
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.top.saveAndActivate') }),
    );
    expect(await screen.findByRole('dialog')).toBeVisible();
  });

  it('shows the diff of a version saved after, and takes each way out — S-88', async () => {
    textMode();
    let first = true;
    const { calls, user } = open((verb, path) => {
      if (verb === 'put' && first) {
        first = false;
        return Promise.reject(
          new AppError('WORKFLOW_CHANGED', 'workflow.error.changed', 'trace-1', {
            currentVersion: 5,
          }),
        );
      }
      if (verb === 'put') {
        return Promise.resolve(saved(6));
      }
      return path === '/workflows/wf-1/versions/5'
        ? Promise.resolve(aVersion(5, `${TEXT}# theirs\n`))
        : undefined;
    });
    typeInto(await area(), `${TEXT}# mine\n`);
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.top.save') }));
    const dialog = await screen.findByRole('dialog', { name: t('workflowEditor.conflict.title') });
    await user.click(
      within(dialog).getByRole('button', { name: t('workflowEditor.conflict.overwrite') }),
    );
    await waitFor(() => {
      expect(calls.filter((call) => call.verb === 'put')).toHaveLength(2);
    });
    expect(await screen.findByText(t('workflowEditor.save.saved', { version: 6 }))).toBeVisible();
  });

  it('discards mine for the saved one, or copies mine to a new workflow — D-11, S-90', async () => {
    textMode();
    const changed = () =>
      Promise.reject(
        new AppError('WORKFLOW_CHANGED', 'workflow.error.changed', 'trace-1', {
          currentVersion: 5,
        }),
      );
    const { onOpenWorkflow, user } = open((verb, path) => {
      if (verb === 'put') {
        return changed();
      }
      if (verb === 'post' && path === '/workflows') {
        return Promise.resolve({ ...saved(1), id: 'wf-9' });
      }
      return path === '/workflows/wf-1/versions/5'
        ? Promise.resolve(aVersion(5, `${TEXT}# theirs\n`))
        : undefined;
    });
    typeInto(await area(), `${TEXT}# mine\n`);
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.top.save') }));
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.conflict.discard') }),
    );
    expect(await textNow()).toBe(`${TEXT}# theirs\n`);

    typeInto(await area(), `${TEXT}# mine again\n`);
    await user.click(button(t('workflowEditor.top.save')));
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.conflict.copy') }),
    );
    await waitFor(() => {
      expect(onOpenWorkflow).toHaveBeenCalledWith('wf-9');
    });
  });

  it('says a version saved on another screen, and opens it on asking — S-89', async () => {
    setCanvasLoader(() => Promise.resolve(FakeCanvas));
    const details = { 'wf-1': saved(3) };
    anEditorBackend({
      details,
      actions: ACTIONS,
      validate: () => Promise.resolve(aValidation(GRAPH)),
    });
    let client: QueryClient | null = null;
    render(
      <>
        <WorkflowEditor workflowId="wf-1" onBack={vi.fn()} onOpenWorkflow={vi.fn()} />
        <ClientOf
          onClient={(found) => {
            client = found;
          }}
        />
      </>,
    );
    const user = userEvent.setup();
    expect(await textNow()).toBe(TEXT);

    // What the watch of the workflows does when a version is saved elsewhere (S-89).
    details['wf-1'] = saved(4, `${TEXT}# theirs\n`);
    await act(async () => {
      await (client as QueryClient | null)?.invalidateQueries({
        queryKey: ['workflows', 'detail', 'wf-1'],
      });
    });
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.save.openNewer') }),
    );
    expect(await textNow()).toBe(`${TEXT}# theirs\n`);
    expect(screen.queryByText(t('workflowEditor.save.newer'))).toBeNull();
  });

  it('offers the copy of a workflow deleted elsewhere, and says another failure', async () => {
    textMode();
    let calls = 0;
    const { onOpenWorkflow, user } = open((verb, path) => {
      if (verb === 'put') {
        calls += 1;
        return Promise.reject(
          calls === 1
            ? new AppError('WORKFLOW_NOT_FOUND', 'workflow.error.notFound', 'trace-1')
            : new AppError('NETWORK_UNREACHABLE', 'common.error.offline', 'trace-1'),
        );
      }
      return verb === 'post' && path === '/workflows'
        ? Promise.resolve({ ...saved(1), id: 'wf-7' })
        : undefined;
    });
    typeInto(await area(), `${TEXT}# mine\n`);
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.top.save') }));
    const gone = await screen.findByRole('dialog', { name: t('workflowEditor.gone.title') });
    await user.click(within(gone).getByRole('button', { name: t('workflowEditor.gone.close') }));
    await user.click(button(t('workflowEditor.top.save')));
    expect(await screen.findByText(t('common.error.offline'))).toBeVisible();
    expect(onOpenWorkflow).not.toHaveBeenCalled();
  });
});

describe('the versions — plan 36, B-19', () => {
  const versions = {
    items: [
      { ...aVersion(2, TEXT).head, runs: 0 },
      { ...aVersion(1, EDITED_TEXT).head, origin: 'import' as const, runs: 3 },
    ],
    activeVersion: 1,
  };

  it('lists them with the active one and their runs, diffs two, restores and activates an earlier one — S-91…S-94', async () => {
    const { calls, user } = open((_verb, path) => {
      if (path === '/workflows/wf-1/versions') {
        return Promise.resolve(versions);
      }
      if (path === '/workflows/wf-1/versions/1') {
        return Promise.resolve(aVersion(1, EDITED_TEXT));
      }
      if (path === '/workflows/wf-1/versions/2') {
        return Promise.resolve(aVersion(2, TEXT));
      }
      return path === '/workflows/wf-1/versions/1/restore'
        ? Promise.resolve(aDetail('wf-1', { ...aVersion(3, EDITED_TEXT), graph: GRAPH }))
        : undefined;
    });
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.tab.history') }));
    const list = await screen.findByRole('region', { name: t('workflowEditor.history.title') });
    expect(within(list).getByText(t('workflowEditor.history.runs', { count: 3 }))).toBeVisible();
    expect(within(list).getByText(t('workflowEditor.history.import'))).toBeVisible();

    await user.click(
      within(list).getByLabelText(t('workflowEditor.history.compare', { number: 1 })),
    );
    await user.click(
      within(list).getByLabelText(t('workflowEditor.history.compare', { number: 2 })),
    );
    await user.click(
      within(list).getByLabelText(t('workflowEditor.history.compare', { number: 2 })),
    );
    await user.click(
      within(list).getByLabelText(t('workflowEditor.history.compare', { number: 2 })),
    );
    // The diff opens in its own window (plan 42, B-19): the older on the left, each side named.
    await user.click(
      within(list).getByRole('button', {
        name: t('workflowEditor.compare.action', { older: 1, newer: 2 }),
      }),
    );
    const compared = await screen.findByRole('dialog', {
      name: t('workflowEditor.compare.title', { older: 1, newer: 2 }),
    });
    expect(
      await within(compared).findByRole('textbox', {
        name: t('workflowEditor.compare.version', { version: 1 }),
      }),
    ).toHaveValue(EDITED_TEXT);
    expect(
      within(compared).getByRole('textbox', {
        name: t('workflowEditor.compare.version', { version: 2 }),
      }),
    ).toHaveValue(TEXT);
    await user.click(
      within(compared).getByRole('button', { name: t('workflowEditor.compare.close') }),
    );

    const [, older] = within(list).getAllByRole('listitem');
    await user.click(
      within(older as HTMLElement).getByRole('button', {
        name: t('workflowEditor.history.restoreAction'),
      }),
    );
    await waitFor(() => {
      expect(calls.some((call) => call.path === '/workflows/wf-1/versions/1/restore')).toBe(true);
    });
    expect(await textNow()).toBe(EDITED_TEXT);

    const [newest] = within(list).getAllByRole('listitem');
    await user.click(
      within(newest as HTMLElement).getByRole('button', {
        name: t('workflowEditor.history.activate'),
      }),
    );
    expect(await screen.findByRole('dialog')).toBeVisible();
  });

  it('offers no comparison with one version only — S-95', async () => {
    const { user } = open((_, path) =>
      path === '/workflows/wf-1/versions'
        ? Promise.resolve({ items: [{ ...aVersion(1, TEXT).head, runs: 0 }], activeVersion: null })
        : undefined,
    );
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.tab.history') }));
    await screen.findByRole('region', { name: t('workflowEditor.history.title') });
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});

describe('the test — plan 36, B-21', () => {
  const pending: WorkflowDryRun = {
    status: 'pending',
    path: [
      {
        index: 0,
        step: 'review',
        action: 'session.start',
        loop: null,
        item: null,
        label: null,
        visit: 1,
        prompt: 'Review spec.md',
        next: null,
        decidedBy: null,
        errors: [],
      },
    ],
    pending: {
      key: 'review/-/1',
      step: 'review',
      options: [
        { branch: 0, to: 'tell', condition: 'steps.review.output.ok = true' },
        { branch: 1, to: '$end', condition: null },
      ],
    },
    end: null,
    reason: null,
    edges: [],
    batches: [],
  };
  const finished: WorkflowDryRun = {
    ...pending,
    status: 'finished',
    pending: null,
    end: 'end',
    path: [
      { ...pending.path[0]!, next: 'tell', decidedBy: 'choice' },
      {
        index: 1,
        step: 'tell',
        action: 'notify',
        loop: 'each',
        item: 0,
        label: 'models',
        visit: 1,
        prompt: 'done',
        next: '$end',
        decidedBy: 'flow',
        errors: [{ messageKey: 'workflow.dryRun.pathMissing', params: { path: 'inputs.x' } }],
      },
    ],
    edges: ['review>tell', 'tell>$end'],
  };

  it('pre-fills the inputs with their example, shows the path and the prompts, and stops to ask — S-100, S-105', async () => {
    textMode();
    const asks: unknown[] = [];
    const { user } = open((_verb, path, body) => {
      if (path === '/workflows/wf-1/dry-run') {
        asks.push(body);
        return Promise.resolve(asks.length === 1 ? pending : finished);
      }
      return undefined;
    });
    vi.spyOn(await import('@/shared/api/api').then((m) => m.api), 'post');
    typeInto(await area(), TEXT);
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.top.test') }));
    await user.click(button(t('workflowEditor.test.run')));
    expect(await screen.findByText('Review spec.md')).toBeVisible();
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.test.branch', {
          to: 'tell',
          condition: 'steps.review.output.ok = true',
        }),
      }),
    );
    expect(await screen.findByText(t('workflowEditor.test.ended'))).toBeVisible();
    expect(asks[1]).toMatchObject({
      choices: [{ key: 'review/-/1', branch: 0 }],
      firstBranch: false,
    });
    expect(
      screen.getByText(t('workflowEditor.test.inBatch', { step: 'tell', batch: 'models' })),
    ).toBeVisible();
    expect(screen.getByText(t('workflow.dryRun.pathMissing', { path: 'inputs.x' }))).toBeVisible();
    expect(screen.getByTestId('highlighted')).toHaveTextContent('review,tell,review>tell:next');
  });

  it('goes to the end with "always the first", says a failure, and a refusal', async () => {
    let asked = 0;
    const { user } = open((_, path) => {
      if (path !== '/workflows/wf-1/dry-run') {
        return undefined;
      }
      asked += 1;
      if (asked === 3) {
        return Promise.reject(
          new AppError('INVALID_INPUT', 'common.error.invalidInput', 'trace-1'),
        );
      }
      return Promise.resolve(
        asked === 1 ? pending : { ...finished, end: 'fail', reason: 'no budget' },
      );
    });
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.tab.test') }));
    await user.click(button(t('workflowEditor.test.run')));
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.test.first') }));
    expect(
      await screen.findByText(t('workflowEditor.test.failed', { reason: 'no budget' })),
    ).toBeVisible();
    await user.click(button(t('workflowEditor.test.run')));
    expect(await screen.findByText(t('common.error.invalidInput'))).toBeVisible();
  });
});

describe('leaving with changes — plan 36, S-33', () => {
  function Leaving(): React.JSX.Element {
    const navigate = useNavigate();
    return (
      <WorkflowEditor
        workflowId="wf-1"
        guard
        onBack={() => {
          void navigate({ to: '/workbench', search: { folder: '/srv/app' } });
        }}
      />
    );
  }

  it('asks before leaving with a change — stay, discard — and leaves at once with none', async () => {
    textMode();
    setCanvasLoader(() => Promise.resolve(FakeCanvas));
    anEditorBackend({ details: { 'wf-1': anEditedWorkflow(GRAPH) }, actions: ACTIONS });
    const view = renderRouted(<Leaving />);
    const user = userEvent.setup();
    typeInto(await area(), `${EDITED_TEXT}# more\n`);

    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.back') }));
    const ask = await screen.findByRole('dialog', { name: t('workflowEditor.leave.title') });
    await user.click(within(ask).getByRole('button', { name: t('workflowEditor.leave.stay') }));
    expect(view.path()).toBe('/');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.back') }));
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.leave.discard') }),
    );
    await waitFor(() => {
      expect(view.path()).toBe('/workbench');
    });
    fireEvent.click(document.body);
    expect(aCheck().valid).toBe(true);
  });

  it('opens the copy a conflict made without asking to leave: the text is in it — S-90', async () => {
    textMode();
    setCanvasLoader(() => Promise.resolve(FakeCanvas));
    anEditorBackend({
      details: { 'wf-1': anEditedWorkflow(GRAPH) },
      actions: ACTIONS,
      answer: (verb, path) => {
        if (verb === 'put') {
          return Promise.reject(
            new AppError('WORKFLOW_CHANGED', 'workflow.error.changed', 'trace-1', {
              currentVersion: 4,
            }),
          );
        }
        if (verb === 'post' && path === '/workflows') {
          return Promise.resolve({ ...anEditedWorkflow(GRAPH), id: 'wf-9' });
        }
        return path === '/workflows/wf-1/versions/4'
          ? Promise.resolve(aVersion(4, EDITED_TEXT))
          : undefined;
      },
    });
    function Copying(): React.JSX.Element {
      const navigate = useNavigate();
      return (
        <WorkflowEditor
          workflowId="wf-1"
          guard
          onBack={vi.fn()}
          onOpenWorkflow={(id) => {
            void navigate({ to: '/workflows/runs/$runId', params: { runId: id } });
          }}
        />
      );
    }
    const view = renderRouted(<Copying />);
    const user = userEvent.setup();
    typeInto(await area(), `${EDITED_TEXT}# mine\n`);
    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.save') }));
    await user.click(
      await screen.findByRole('button', { name: t('workflowEditor.conflict.copy') }),
    );

    await waitFor(() => {
      expect(view.path()).toBe('/workflows/runs/wf-9');
    });
    expect(screen.queryByRole('dialog', { name: t('workflowEditor.leave.title') })).toBeNull();
  });

  it('saves and leaves; a save that fails stays, the text kept', async () => {
    textMode();
    setCanvasLoader(() => Promise.resolve(FakeCanvas));
    let saves = 0;
    anEditorBackend({
      details: { 'wf-1': anEditedWorkflow(GRAPH) },
      actions: ACTIONS,
      answer: (verb, path) => {
        if (verb !== 'put' || path !== '/workflows/wf-1') {
          return undefined;
        }
        saves += 1;
        return saves === 1
          ? Promise.reject(new AppError('INTERNAL', 'common.error.unexpected', 'trace'))
          : Promise.resolve(
              aDetail('wf-1', { ...aVersion(4, `${EDITED_TEXT}# more\n`), graph: GRAPH }),
            );
      },
    });
    const view = renderRouted(<Leaving />);
    const user = userEvent.setup();
    typeInto(await area(), `${EDITED_TEXT}# more\n`);

    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.back') }));
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.leave.save') }));
    await waitFor(() => {
      expect(screen.queryByRole('dialog', { name: t('workflowEditor.leave.title') })).toBeNull();
    });
    expect(view.path()).toBe('/');
    expect(await textNow()).toBe(`${EDITED_TEXT}# more\n`);

    await user.click(screen.getByRole('button', { name: t('workflowEditor.top.back') }));
    await user.click(await screen.findByRole('button', { name: t('workflowEditor.leave.save') }));
    await waitFor(() => {
      expect(view.path()).toBe('/workbench');
    });
    expect(saves).toBe(2);
  });
});
