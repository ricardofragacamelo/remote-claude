import { afterEach, describe, expect, it, vi } from 'vitest';
import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import { AgentPicker } from '@/features/agent-settings';
import { NO_AGENT } from '@/features/workflow-editor/lib/workflow-agent';
import type { WorkflowAgent } from '@/features/workflow-editor/lib/workflow-agent';
import { api } from '@/shared/api/api';
import { render, translator } from '../../../support/render';
import {
  FieldHarness,
  aField,
  aFieldContext,
  anAgentBackend,
  changes,
} from '../../../support/workflow-fields';

const t = translator('en');
const label = (name: string): string => t(`workflowField.${name}.label`);
const select = (name: string) => screen.getByRole('combobox', { name: label(name) });
const names = (element: HTMLElement): (string | null)[] =>
  within(element)
    .getAllByRole('option')
    .map((option) => option.textContent);
/** Waits for the models of the engine to be read into the select of [name]. */
const loaded = (name: string, model = 'Sonnet') =>
  within(select(name)).findByRole('option', { name: model });

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the model of a field — plan 42, agent everywhere', () => {
  const model = aField('model', 'model');

  it("offers the engine's models, the first being its configured default, named with whose it is", async () => {
    anAgentBackend();
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={model} onChange={onChange} />);
    await loaded('model');
    expect(names(select('model'))).toEqual([
      t('workflowEditor.agent.defaultModel', {
        model: 'Sonnet',
        from: t('workflowEditor.agent.fromUser'),
      }),
      'Sonnet',
      'Haiku',
    ]);
    expect(screen.getByText('fast')).toBeInTheDocument();
    expect(
      screen.getByText(t('workflowEditor.agent.accepted', { agent: 'Claude' })),
    ).toBeInTheDocument();
    await user.selectOptions(select('model'), 'haiku');
    expect(onChange).toHaveBeenLastCalledWith('haiku');
    expect(screen.getByText('cheap')).toBeInTheDocument();
    await user.selectOptions(select('model'), '');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('keeps a model the engine does not offer, said as such', async () => {
    anAgentBackend();
    render(<FieldHarness field={model} initial="opus-old" onChange={changes()} />);
    await loaded('model');
    expect(select('model')).toHaveValue('opus-old');
    expect(
      within(select('model')).getByRole('option', {
        name: t('workflowEditor.agent.notOffered', { model: 'opus-old' }),
      }),
    ).toBeInTheDocument();
  });

  it('says it is still reading, naming no default yet', () => {
    anAgentBackend({ pending: true });
    render(<FieldHarness field={model} onChange={changes()} />);
    expect(select('model')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByText(t('workflowEditor.agent.loading'))).toBeInTheDocument();
    expect(names(select('model'))).toEqual([t('workflowEditor.agent.defaultModelUnknown')]);
  });

  it('takes the name as written when the models cannot be read', async () => {
    anAgentBackend({ failModels: true });
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={model} onChange={onChange} />);
    expect(await screen.findByText(t('workflowEditor.agent.modelsFailed'))).toBeInTheDocument();
    await user.type(screen.getByRole('textbox', { name: label('model') }), 'my-model');
    await user.tab();
    expect(onChange).toHaveBeenLastCalledWith('my-model');
  });

  it('reads the models of the engine written beside it', async () => {
    const get = anAgentBackend();
    render(<FieldHarness field={model} siblings={{ engine: 'other' }} onChange={changes()} />);
    await loaded('model', 'Tiny');
    expect(names(select('model'))[0]).toBe(t('workflowEditor.agent.defaultModelUnknown'));
    expect(
      screen.getByText(t('workflowEditor.agent.accepted', { agent: 'Other Agent' })),
    ).toBeInTheDocument();
    expect(get).toHaveBeenCalledWith('/engines/other/models');
  });
});

describe('the effort of a field — plan 42, agent everywhere', () => {
  const effort = aField('effort', 'effort');

  it('offers the levels of the model chosen beside, the configured default first', async () => {
    anAgentBackend();
    const user = userEvent.setup();
    const onChange = changes();
    render(<FieldHarness field={effort} siblings={{ model: 'sonnet' }} onChange={onChange} />);
    await waitFor(() => {
      expect(names(select('effort'))).toEqual([
        t('workflowEditor.agent.defaultEffort', {
          effort: t('sessions.effort.high'),
          from: t('workflowEditor.agent.fromInstallation'),
        }),
        t('sessions.effort.low'),
        t('sessions.effort.high'),
      ]);
    });
    await user.selectOptions(select('effort'), 'low');
    expect(onChange).toHaveBeenLastCalledWith('low');
    await user.selectOptions(select('effort'), '');
    expect(onChange).toHaveBeenLastCalledWith(undefined);
  });

  it('turns off for a model that takes no level, keeping a level already written', async () => {
    anAgentBackend();
    const { unmount } = render(
      <FieldHarness field={effort} siblings={{ model: 'haiku' }} onChange={changes()} />,
    );
    await waitFor(() => {
      expect(select('effort')).toBeDisabled();
    });
    expect(screen.getByText(t('workflowEditor.agent.noEffort'))).toBeInTheDocument();
    unmount();

    render(
      <FieldHarness
        field={effort}
        initial="high"
        siblings={{ model: 'haiku' }}
        onChange={changes()}
      />,
    );
    await within(select('effort')).findByRole('option', {
      name: t('workflowEditor.agent.notOffered', { model: t('sessions.effort.high') }),
    });
    expect(select('effort')).toBeEnabled();
  });

  it('follows the configured default model when none is chosen, and offers every level for one unknown', async () => {
    anAgentBackend();
    const { unmount } = render(<FieldHarness field={effort} onChange={changes()} />);
    await waitFor(() => {
      expect(names(select('effort'))).toHaveLength(3);
    });
    unmount();

    render(
      <FieldHarness
        field={effort}
        initial="turbo"
        siblings={{ engine: 'other', model: 'gone' }}
        onChange={changes()}
      />,
    );
    await waitFor(() => {
      expect(names(select('effort'))).toEqual([
        t('workflowEditor.agent.defaultModelUnknown'),
        t('workflowEditor.agent.notOffered', { model: 'turbo' }),
        ...['low', 'medium', 'high', 'xhigh', 'max'].map((level) => t(`sessions.effort.${level}`)),
      ]);
    });
  });

  it('says it is still reading, and is not turned off meanwhile', () => {
    anAgentBackend({ pending: true });
    render(<FieldHarness field={effort} onChange={changes()} />);
    expect(select('effort')).toHaveAttribute('aria-busy', 'true');
    expect(select('effort')).toBeEnabled();
    expect(screen.getByText(t('workflowEditor.agent.loading'))).toBeInTheDocument();
  });
});

describe("what a field takes of the workflow's agent — plan 42, agent everywhere", () => {
  const model = aField('model', 'model');
  const effort = aField('effort', 'effort');
  const workflow: WorkflowAgent = { engine: 'claude', model: 'sonnet', effort: 'low' };

  it("offers the workflow's model and effort first, for a session of the same engine", async () => {
    anAgentBackend();
    const inheritedAt = vi.fn(() => workflow);
    render(
      <>
        <FieldHarness
          field={model}
          context={aFieldContext({ inheritedAt })}
          siblings={{ engine: 'claude' }}
          onChange={changes()}
        />
        <FieldHarness
          field={effort}
          context={aFieldContext({ inheritedAt })}
          siblings={{ engine: 'claude' }}
          onChange={changes()}
        />
      </>,
    );
    await loaded('model');
    expect(names(select('model'))[0]).toBe(
      t('workflowEditor.agent.workflowModel', { model: 'Sonnet' }),
    );
    expect(names(select('effort'))).toEqual([
      t('workflowEditor.agent.workflowEffort', { effort: t('sessions.effort.low') }),
      t('sessions.effort.low'),
      t('sessions.effort.high'),
    ]);
    expect(inheritedAt).toHaveBeenCalledWith('model');
    expect(inheritedAt).toHaveBeenCalledWith('effort');
  });

  it("names the workflow's model and effort as what clearing gives, even while the field holds its own", async () => {
    anAgentBackend();
    render(
      <>
        <FieldHarness
          field={model}
          initial="haiku"
          context={aFieldContext({ inheritedAt: () => workflow })}
          siblings={{ engine: 'claude', model: 'haiku', effort: 'high' }}
          onChange={changes()}
        />
        <FieldHarness
          field={effort}
          initial="high"
          context={aFieldContext({ inheritedAt: () => workflow })}
          siblings={{ engine: 'claude', model: 'sonnet', effort: 'high' }}
          onChange={changes()}
        />
      </>,
    );
    await loaded('model');
    expect(select('model')).toHaveValue('haiku');
    expect(names(select('model'))[0]).toBe(
      t('workflowEditor.agent.workflowModel', { model: 'Sonnet' }),
    );
    expect(names(select('effort'))[0]).toBe(
      t('workflowEditor.agent.workflowEffort', { effort: t('sessions.effort.low') }),
    );
  });

  it('takes nothing of a workflow of another engine', async () => {
    const get = anAgentBackend();
    render(
      <FieldHarness
        field={model}
        context={aFieldContext({ inheritedAt: () => workflow })}
        siblings={{ engine: 'other' }}
        onChange={changes()}
      />,
    );
    await loaded('model', 'Tiny');
    expect(names(select('model'))[0]).toBe(t('workflowEditor.agent.defaultModelUnknown'));
    expect(get).not.toHaveBeenCalledWith('/engines/claude/models');
  });

  it("takes the workflow's model when neither names an engine — both the default one", async () => {
    anAgentBackend();
    render(
      <FieldHarness
        field={model}
        context={aFieldContext({ inheritedAt: () => ({ ...NO_AGENT, model: 'haiku' }) })}
        onChange={changes()}
      />,
    );
    await loaded('model');
    expect(names(select('model'))[0]).toBe(
      t('workflowEditor.agent.workflowModel', { model: 'Haiku' }),
    );
    expect(screen.getByText('cheap')).toBeInTheDocument();
  });

  it('names a model of the workflow the engine does not list by its value', async () => {
    anAgentBackend();
    render(
      <FieldHarness
        field={model}
        context={aFieldContext({ inheritedAt: () => ({ ...NO_AGENT, model: 'custom-1' }) })}
        onChange={changes()}
      />,
    );
    await loaded('model');
    expect(names(select('model'))[0]).toBe(
      t('workflowEditor.agent.workflowModel', { model: 'custom-1' }),
    );
  });
});

/** The picker kept as a form keeps it: each change is the agent it is drawn with next. */
function PickerHarness({
  initial = NO_AGENT,
  folder,
  onChange,
}: {
  readonly initial?: WorkflowAgent;
  readonly folder?: string;
  onChange(agent: WorkflowAgent): void;
}): React.JSX.Element {
  const [agent, setAgent] = useState(initial);
  return (
    <AgentPicker
      agent={agent}
      {...(folder === undefined ? {} : { folder })}
      onChange={(next) => {
        onChange(next);
        setAgent(next);
      }}
    />
  );
}

describe('the agent of a conversation — plan 42, AgentPicker', () => {
  const engine = () => screen.getByRole('combobox', { name: t('workflowEditor.agent.engine') });
  const modelBox = () => screen.getByRole('combobox', { name: t('workflowEditor.agent.model') });
  const effortBox = () => screen.getByRole('combobox', { name: t('workflowEditor.agent.effort') });

  it('offers the engines, their default first, with the three named as one group', async () => {
    anAgentBackend();
    render(<PickerHarness onChange={vi.fn()} />);
    expect(
      screen.getByRole('group', { name: t('workflowEditor.agent.legend') }),
    ).toBeInTheDocument();
    await within(engine()).findByRole('option', { name: 'Claude' });
    expect(names(engine())).toEqual([
      t('workflowEditor.agent.defaultEngine', { agent: 'Claude' }),
      'Claude',
      'Other Agent',
    ]);
  });

  it('clears the model and the effort when the engine changes, and lists its own models', async () => {
    anAgentBackend();
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <PickerHarness
        initial={{ engine: null, model: 'sonnet', effort: 'high' }}
        onChange={onChange}
      />,
    );
    await within(engine()).findByRole('option', { name: 'Other Agent' });
    await user.selectOptions(engine(), 'other');
    expect(onChange).toHaveBeenLastCalledWith({ engine: 'other', model: null, effort: null });
    await within(modelBox()).findByRole('option', { name: 'Tiny' });
    await user.selectOptions(engine(), '');
    expect(onChange).toHaveBeenLastCalledWith({ engine: null, model: null, effort: null });
  });

  it('clears an effort the model chosen does not take, and keeps one it does', async () => {
    anAgentBackend();
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <PickerHarness
        initial={{ engine: 'claude', model: null, effort: 'high' }}
        onChange={onChange}
      />,
    );
    await within(modelBox()).findByRole('option', { name: 'Sonnet' });
    await user.selectOptions(modelBox(), 'sonnet');
    expect(onChange).toHaveBeenLastCalledWith({
      engine: 'claude',
      model: 'sonnet',
      effort: 'high',
    });
    await user.selectOptions(modelBox(), 'haiku');
    expect(onChange).toHaveBeenLastCalledWith({ engine: 'claude', model: 'haiku', effort: null });
    expect(effortBox()).toBeDisabled();
  });

  it('reads the levels of the configured default model when the model goes back to the default', async () => {
    anAgentBackend();
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <PickerHarness
        initial={{ engine: null, model: 'haiku', effort: 'medium' }}
        onChange={onChange}
      />,
    );
    await within(modelBox()).findByRole('option', { name: 'Sonnet' });
    await user.selectOptions(modelBox(), '');
    // Sonnet, the default, takes low and high: medium goes.
    expect(onChange).toHaveBeenLastCalledWith({ engine: null, model: null, effort: null });
    await user.selectOptions(effortBox(), 'high');
    expect(onChange).toHaveBeenLastCalledWith({ engine: null, model: null, effort: 'high' });
    await user.selectOptions(modelBox(), '');
    expect(onChange).toHaveBeenLastCalledWith({ engine: null, model: null, effort: 'high' });
  });

  it('reads the choices and defaults of the folder', async () => {
    const get = anAgentBackend();
    render(<PickerHarness folder="/srv/app" onChange={vi.fn()} />);
    await waitFor(() => {
      expect(get).toHaveBeenCalledWith('/engines/claude/defaults?folder=%2Fsrv%2Fapp');
    });
    expect(api.get).toHaveBeenCalledWith('/engines/claude/models?folder=%2Fsrv%2Fapp');
  });
});
