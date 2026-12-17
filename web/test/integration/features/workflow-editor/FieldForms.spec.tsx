import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { WorkflowIssue } from '@remote-claude/contracts';

import { BuilderQuickAsks } from '@/features/workflow-editor/components/BuilderQuickAsks';
import { BuilderSetup } from '@/features/workflow-editor/components/BuilderSetup';
import { ConfigurationPanel } from '@/features/workflow-editor/components/ConfigurationPanel';
import { NodeForm, sectionOf } from '@/features/workflow-editor/components/NodeForm';
import { StepPanel } from '@/features/workflow-editor/components/StepPanel';
import type { EditorTools } from '@/features/workflow-editor/hooks/useEditorTools';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { render, translator } from '../../../support/render';
import { EDITED_TEXT, anAction } from '../../../support/workflow-editor';
import { aGraph, aNode } from '../../../support/workflow-graph';
import { NO_AGENT } from '@/features/workflow-editor/lib/workflow-agent';
import { aField, aFieldContext, anAgentBackend } from '../../../support/workflow-fields';

const t = translator('en');
const label = (name: string): string => t(`workflowField.${name}.label`);

beforeEach(() => {
  anAgentBackend();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the sections of the form of a step — plan 42, B-01', () => {
  const ACTION = anAction('session.start', {
    fields: [
      ...anAction('x').fields,
      aField('model', 'model'),
      aField('effort', 'effort'),
      aField('timeout', 'duration'),
      aField('notes', 'longText'),
      aField('title', 'text'),
      aField('next', 'text'),
    ],
  });

  function form(values: Record<string, unknown> = {}) {
    const onChange = vi.fn();
    const onRename = vi.fn();
    render(
      <NodeForm
        step="review"
        action={ACTION}
        values={values}
        context={aFieldContext()}
        onChange={onChange}
        onRename={onRename}
      />,
    );
    return { onChange, onRename };
  }
  const section = (name: string) =>
    screen.getByRole('button', { name: t(`workflowEditor.section.${name}`) });

  it('groups the fields by section, each saying how many of its fields are filled', () => {
    form({ prompt: 'Review', model: 'sonnet', notes: [], timeout: '' });
    const titles = screen
      .getAllByRole('button', { expanded: false })
      .concat(screen.getAllByRole('button', { expanded: true }))
      .map((button) => button.textContent);
    expect(titles).toHaveLength(5);
    expect(section('essential')).toHaveAttribute('aria-expanded', 'true');
    for (const closed of ['agent', 'timing', 'description', 'more']) {
      expect(section(closed)).toHaveAttribute('aria-expanded', 'false');
    }
    const counts = screen.getAllByText(/of \d+ filled$/).map((count) => count.textContent);
    expect(counts).toEqual([
      t('workflowEditor.section.filled', { done: 1, total: 1 }),
      t('workflowEditor.section.filled', { done: 1, total: 2 }),
      t('workflowEditor.section.filled', { done: 0, total: 1 }),
      t('workflowEditor.section.filled', { done: 0, total: 1 }),
      t('workflowEditor.section.filled', { done: 0, total: 1 }),
    ]);
    // The flow of the step is edited by "Where it goes", never here.
    expect(screen.queryByLabelText(label('next'))).toBeNull();
  });

  it('opens and closes a section, and writes a field of it', async () => {
    const user = userEvent.setup();
    const { onChange } = form({ prompt: 'Review' });
    expect(screen.queryByLabelText(label('model'))).toBeNull();
    await user.click(section('agent'));
    await user.selectOptions(screen.getByLabelText(label('model')), 'haiku');
    expect(onChange).toHaveBeenCalledWith('model', 'haiku');
    await user.click(section('essential'));
    expect(screen.queryByLabelText(t('workflowEditor.form.name'))).toBeNull();
    await user.click(section('agent'));
    expect(screen.queryByLabelText(label('model'))).toBeNull();
  });

  it('chooses the effort among the levels of the model the step names', async () => {
    const user = userEvent.setup();
    form({ prompt: 'Review', model: 'haiku' });
    await user.click(section('agent'));
    expect(screen.getByLabelText(label('effort'))).toBeDisabled();
  });

  it('keeps only the essential section for an action whose fields are all required', () => {
    render(
      <NodeForm
        step="ask"
        action={anAction('notify', { fields: [] })}
        values={{}}
        context={aFieldContext()}
        onChange={vi.fn()}
        onRename={vi.fn()}
      />,
    );
    expect(screen.getAllByRole('button', { expanded: true })).toHaveLength(1);
    expect(
      screen.getByText(t('workflowEditor.section.filled', { done: 0, total: 0 })),
    ).toBeInTheDocument();
  });

  it('renames the step on leaving its name, only to a name the format takes', async () => {
    const user = userEvent.setup();
    const { onRename } = form({ prompt: 'Review' });
    const name = screen.getByLabelText(t('workflowEditor.form.name'));
    expect(name).toHaveValue('review');
    // Left as it was, nothing is renamed.
    await user.click(name);
    await user.tab();
    expect(onRename).not.toHaveBeenCalled();

    for (const wrong of ['Bad name', '1step', 'a'.repeat(65)]) {
      await user.clear(name);
      await user.type(name, wrong);
      expect(screen.getByRole('alert')).toHaveTextContent(t('workflowEditor.form.nameInvalid'));
      expect(name).toHaveAttribute('aria-invalid', 'true');
      await user.tab();
      expect(onRename).not.toHaveBeenCalled();
    }

    await user.clear(name);
    await user.type(name, `r${'e'.repeat(63)}`);
    expect(screen.queryByRole('alert')).toBeNull();
    await user.clear(name);
    await user.type(name, 'check-2');
    await user.tab();
    expect(onRename).toHaveBeenCalledWith('check-2');
  });

  it('puts each field in the first section that takes it', () => {
    expect(sectionOf(aField('anything', 'text', { required: true }))).toBe('essential');
    expect(sectionOf(aField('engine', 'engine'))).toBe('agent');
    expect(sectionOf(aField('remediations', 'list'))).toBe('timing');
    expect(sectionOf(aField('description', 'text'))).toBe('description');
    expect(sectionOf(aField('anything', 'text'))).toBe('more');
  });
});

describe('the chosen step, with its form — plan 42, B-01', () => {
  const node = aNode('review', 'session', { x: 0, y: 0 }, { action: 'session.start' });
  const tools = (): EditorTools =>
    ({
      refusal: null,
      askVisits: null,
      removal: null,
      field: vi.fn(),
      rename: vi.fn(() => true),
      remove: vi.fn(),
      link: vi.fn(),
      unlink: vi.fn(),
      condition: vi.fn(),
      loopWith: vi.fn(),
      cancelRemoval: vi.fn(),
      confirmRemoval: vi.fn(),
    }) as unknown as EditorTools;

  function panel(extra: Partial<React.ComponentProps<typeof StepPanel>> = {}) {
    const props = {
      node,
      action: anAction('session.start'),
      graph: aGraph([node], []),
      text: EDITED_TEXT,
      tools: tools(),
      locked: false,
      onRenamed: vi.fn(),
      ...extra,
    };
    render(<StepPanel {...props} />);
    return props;
  }

  it('asks the assistant about a field of the step, naming the step', async () => {
    const user = userEvent.setup();
    const onAskField = vi.fn();
    panel({ onAskField });
    await user.click(
      await screen.findByRole('button', {
        name: t('workflowEditor.field.ask', { field: label('prompt') }),
      }),
    );
    expect(onAskField).toHaveBeenCalledWith('review', 'prompt', label('prompt'));
  });

  it('writes a field and renames the step through the tools of the editor', async () => {
    const user = userEvent.setup();
    const { tools: used, onRenamed } = panel();
    const prompt = screen.getByLabelText(label('prompt'));
    await user.clear(prompt);
    await user.type(prompt, 'Again');
    await user.tab();
    expect(used.field).toHaveBeenCalledWith('review', 'prompt', 'Again');
    const name = screen.getByLabelText(t('workflowEditor.form.name'));
    await user.clear(name);
    await user.type(name, 'check');
    await user.tab();
    expect(used.rename).toHaveBeenCalledWith('review', 'check');
    expect(onRenamed).toHaveBeenCalledWith('check');
    expect(
      screen.queryByRole('button', {
        name: t('workflowEditor.field.ask', { field: label('prompt') }),
      }),
    ).toBeNull();
  });

  it('edits nothing while the text does not read', () => {
    panel({ locked: true });
    expect(screen.queryByRole('form')).toBeNull();
  });
});

describe('the mode Configuration, by section — plan 42, B-07', () => {
  const FIELDS = [
    aField('name', 'text', { required: true }),
    aField('description', 'longText'),
    aField('limits', 'object', { children: [aField('maxSessions', 'number')] }),
    aField('worktree', 'boolean'),
  ];
  const fixable: WorkflowIssue = {
    path: 'limits.maxSessions',
    line: 3,
    column: 3,
    messageKey: 'workflow.error.invalidType',
    params: {},
    fix: { kind: 'removeField', path: 'limits', field: 'maxSessions', value: null },
  };
  const listed: WorkflowIssue = {
    path: 'worktree[0]',
    line: 4,
    column: 1,
    messageKey: 'workflow.error.invalidType',
    params: {},
  };

  function panel(text = 'name: review\nlimits: { maxSessions: 2 }\n', extra = {}) {
    const props = {
      onChange: vi.fn(),
      onShowText: vi.fn(),
      onFix: vi.fn(),
      ...extra,
    };
    render(
      <ConfigurationPanel fields={FIELDS} text={text} errors={[fixable, listed]} {...props} />,
    );
    return props;
  }

  it('draws a section for each group the catalogue fills, the rest in "Other"', () => {
    panel();
    const regions = screen
      .getAllByRole('region')
      .map((region) => region.getAttribute('aria-label'));
    expect(regions).toEqual([
      t('workflowEditor.config.general'),
      t('workflowEditor.config.limits'),
      t('workflowEditor.config.other'),
    ]);
    expect(screen.getByText(t('workflowEditor.config.generalHelp'))).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: label('maxSessions') })).toHaveValue('2');
  });

  it('opens the text on the first field of a section', async () => {
    const user = userEvent.setup();
    const { onShowText } = panel();
    await user.click(
      screen.getByRole('button', {
        name: t('workflowEditor.config.showSection', {
          section: t('workflowEditor.config.limits'),
        }),
      }),
    );
    expect(onShowText).toHaveBeenCalledWith('limits');
  });

  it('closes a section and opens it again', async () => {
    const user = userEvent.setup();
    panel();
    const general = screen.getByRole('button', { name: t('workflowEditor.config.general') });
    await user.click(general);
    expect(screen.queryByRole('region', { name: t('workflowEditor.config.general') })).toBeNull();
    await user.click(general);
    expect(screen.getByRole('region', { name: t('workflowEditor.config.general') })).toBeVisible();
  });

  it('offers the certain corrections of a section, each with its button', async () => {
    const user = userEvent.setup();
    const { onFix } = panel();
    const limits = screen.getByRole('region', { name: t('workflowEditor.config.limits') });
    await user.click(
      within(limits).getByRole('button', { name: t('workflowEditor.problems.fix') }),
    );
    expect(onFix).toHaveBeenCalledWith(fixable);
    const other = screen.getByRole('region', { name: t('workflowEditor.config.other') });
    expect(
      within(other).queryByRole('button', { name: t('workflowEditor.problems.fix') }),
    ).toBeNull();
  });

  it('writes a field and asks the assistant about one', async () => {
    const user = userEvent.setup();
    const onAskField = vi.fn();
    const { onChange } = panel(undefined, { onAskField });
    await user.click(screen.getByLabelText(label('worktree')));
    expect(onChange).toHaveBeenCalledWith('worktree', true);
    await user.click(
      screen.getByRole('button', { name: t('workflowEditor.field.ask', { field: label('name') }) }),
    );
    expect(onAskField).toHaveBeenCalledWith('name', label('name'));
  });

  it('draws empty fields for a text that is a list', () => {
    panel('- a\n- b\n');
    expect(screen.getByRole('textbox', { name: label('name') })).toHaveValue('');
  });
});

describe("the workflow's agent in its forms — plan 42, agent everywhere", () => {
  const AGENT_FIELDS = [
    aField('engine', 'engine'),
    aField('model', 'model'),
    aField('effort', 'effort'),
  ];
  const TOP = 'name: review\nengine: claude\nmodel: haiku\neffort: low\n';
  const first = (element: HTMLElement) => within(element).getAllByRole('option')[0]?.textContent;

  it("never gives the workflow's own model its own value as a default, but gives it to a responder", async () => {
    const responders = aField('responders', 'object', {
      children: [aField('architect', 'object', { children: AGENT_FIELDS })],
    });
    render(
      <ConfigurationPanel
        fields={[...AGENT_FIELDS, responders]}
        text={`${TOP}responders:\n  architect: { engine: claude }\n`}
        errors={[]}
        onChange={vi.fn()}
        onShowText={vi.fn()}
        onFix={vi.fn()}
      />,
    );
    const engineSection = screen.getByRole('region', { name: t('workflowEditor.config.engine') });
    const [top, architect] = within(engineSection).getAllByLabelText(label('model'));
    await within(top as HTMLElement).findByRole('option', { name: 'Sonnet' });
    expect(top).toHaveValue('haiku');
    expect(first(top as HTMLElement)).toBe(
      t('workflowEditor.agent.defaultModel', {
        model: 'Sonnet',
        from: t('workflowEditor.agent.fromUser'),
      }),
    );
    expect(first(architect as HTMLElement)).toBe(
      t('workflowEditor.agent.workflowModel', { model: 'Haiku' }),
    );
  });

  it("gives a responder of another engine nothing of the workflow's agent", async () => {
    const responders = aField('responders', 'object', {
      children: [aField('architect', 'object', { children: AGENT_FIELDS })],
    });
    render(
      <ConfigurationPanel
        fields={[responders]}
        text={`${TOP}responders:\n  architect: { engine: other }\n`}
        errors={[]}
        onChange={vi.fn()}
        onShowText={vi.fn()}
        onFix={vi.fn()}
      />,
    );
    const architect = screen.getByLabelText(label('model'));
    await within(architect).findByRole('option', { name: 'Tiny' });
    expect(first(architect)).toBe(t('workflowEditor.agent.defaultModelUnknown'));
  });

  function stepPanel(step: string) {
    const node = aNode('review', 'session', { x: 0, y: 0 }, { action: 'session.start' });
    render(
      <StepPanel
        node={node}
        action={anAction('session.start', { fields: AGENT_FIELDS })}
        graph={aGraph([node], [])}
        text={`${TOP}steps:\n  review:\n    action: session.start\n${step}`}
        tools={
          {
            field: vi.fn(),
            removal: null,
            refusal: null,
            askVisits: null,
          } as unknown as EditorTools
        }
        locked={false}
        onRenamed={vi.fn()}
      />,
    );
  }

  it("gives a step of the workflow's engine its model and effort", async () => {
    const user = userEvent.setup();
    stepPanel('');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.section.agent') }));
    const model = screen.getByLabelText(label('model'));
    await within(model).findByRole('option', { name: 'Sonnet' });
    expect(model).toHaveValue('');
    expect(first(model)).toBe(t('workflowEditor.agent.workflowModel', { model: 'Haiku' }));
    const effort = screen.getByLabelText(label('effort'));
    expect(first(effort)).toBe(
      t('workflowEditor.agent.workflowEffort', { effort: t('sessions.effort.low') }),
    );
    // Haiku, the model the step takes from the workflow, takes no level of effort.
    expect(effort).toBeDisabled();
  });

  it('gives a step of another engine nothing of the workflow', async () => {
    const user = userEvent.setup();
    stepPanel('    engine: other\n');
    await user.click(screen.getByRole('button', { name: t('workflowEditor.section.agent') }));
    const model = screen.getByLabelText(label('model'));
    await within(model).findByRole('option', { name: 'Tiny' });
    expect(first(model)).toBe(t('workflowEditor.agent.defaultModelUnknown'));
  });
});

describe('before a conversation with the assistant — plan 41, B-09', () => {
  const setupOf = (folder: string | undefined) => ({
    folder,
    setFolder: vi.fn(),
    agent: NO_AGENT,
    setAgent: vi.fn(),
  });

  it('turns the requests off, saying why, until a folder is chosen', () => {
    render(
      <BuilderSetup setup={setupOf(undefined)} opening={false} error={null} onStart={vi.fn()} />,
    );
    expect(screen.getByText(t('workflowEditor.builder.needsFolder'))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: t('workflowEditor.builder.start') })).toBeDisabled();
    for (const ask of screen
      .getAllByRole('button', { name: /./ })
      .filter((button) => button.hasAttribute('aria-describedby'))) {
      expect(ask).toBeDisabled();
    }
    expect(screen.getByText(t('workflowEditor.builder.howTitle'))).toBeInTheDocument();
  });

  it('starts on the folder chosen, with a request made ready or without one', async () => {
    const user = userEvent.setup();
    const onStart = vi.fn();
    render(
      <BuilderSetup setup={setupOf('/srv/app')} opening={false} error={null} onStart={onStart} />,
    );
    await user.click(screen.getByRole('button', { name: t('workflowEditor.ask.review') }));
    expect(onStart).toHaveBeenCalledWith('/srv/app', {
      prompt: t('workflowEditor.ask.reviewPrompt'),
      intent: 'review',
    });
    await user.click(screen.getByRole('button', { name: t('workflowEditor.builder.start') }));
    expect(onStart).toHaveBeenLastCalledWith('/srv/app');
  });

  it('says a refusal in words, and waits while the conversation opens', () => {
    render(
      <BuilderSetup
        setup={setupOf('/srv/app')}
        opening
        error={new AppError('BUILDER_BUSY', 'workflowEditor.builder.title', 'trace-1')}
        onStart={vi.fn()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent(t('workflowEditor.builder.title'));
    expect(screen.getByRole('button', { name: t('workflowEditor.builder.start') })).toBeDisabled();
  });

  it('chooses the agent of the conversation, for the folder chosen', async () => {
    const user = userEvent.setup();
    const setup = setupOf('/srv/app');
    render(<BuilderSetup setup={setup} opening={false} error={null} onStart={vi.fn()} />);
    await screen.findByRole('option', { name: 'Sonnet' });
    await user.selectOptions(
      screen.getByRole('combobox', { name: t('workflowEditor.agent.model') }),
      'sonnet',
    );
    expect(setup.setAgent).toHaveBeenCalledWith({ engine: null, model: 'sonnet', effort: null });
    expect(api.get).toHaveBeenCalledWith('/engines/claude/models?folder=%2Fsrv%2Fapp');
  });

  it('names each request by its name, says what it does, and sends its words', async () => {
    const user = userEvent.setup();
    const onAsk = vi.fn();
    const { rerender } = render(<BuilderQuickAsks disabled={false} onAsk={onAsk} />);
    const explain = screen.getByRole('button', { name: t('workflowEditor.ask.explain') });
    expect(explain).toHaveAccessibleDescription(t('workflowEditor.ask.explainHelp'));
    await user.click(explain);
    expect(onAsk).toHaveBeenCalledWith({
      prompt: t('workflowEditor.ask.explainPrompt'),
      intent: 'explain',
    });
    rerender(<BuilderQuickAsks disabled onAsk={onAsk} />);
    expect(screen.getByRole('button', { name: t('workflowEditor.ask.explain') })).toBeDisabled();
  });
});
