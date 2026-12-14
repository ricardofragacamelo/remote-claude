import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import { BuilderPanel } from '@/features/workflow-editor/components/BuilderPanel';
import type { BuilderControl } from '@/features/workflow-editor/hooks/useBuilderConversation';
import type { BuilderSetup } from '@/features/workflow-editor/hooks/useBuilderSetup';
import type { WorkflowDocument } from '@/features/workflow-editor/hooks/useWorkflowDocument';
import { api } from '@/shared/api/api';
import { AppError } from '@/shared/api/errors';
import { anEngineList } from '../../../support/engines';
import { render } from '../../../support/render';

const OLD = 'format: remote-claude/workflow@1\nname: "Old"\n';
const NEW = 'format: remote-claude/workflow@1\nname: "New"\n';

beforeEach(() => {
  vi.spyOn(api, 'get').mockImplementation((path: string) => {
    if (path === '/engines') {
      return Promise.resolve(anEngineList()) as never;
    }
    if (path === '/workspaces/open-folders') {
      return Promise.resolve({ folders: [{ path: '/srv/app' }] }) as never;
    }
    return Promise.resolve({ folders: [] }) as never;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

function aConversation(
  more: Partial<WorkflowBuilderConversation> = {},
): WorkflowBuilderConversation {
  return {
    id: 'c1',
    workflowId: 'wf-1',
    sessionId: 's1',
    workspace: '/srv/app',
    model: null,
    state: 'ready',
    round: 0,
    maxRounds: 3,
    endedReason: null,
    turns: [],
    ...more,
  };
}

type Turn = WorkflowBuilderConversation['turns'][number];

function aTurn(more: Partial<Turn> = {}): Turn {
  return {
    id: 't1',
    prompt: 'a notice',
    at: '2026-12-14T10:00:00.000Z',
    status: 'answered',
    reply: 'Here is **one**.',
    proposal: { yaml: NEW, valid: true, errors: [], rounds: 0, graph: null },
    failure: null,
    ...more,
  };
}

function aBuilder(more: Partial<BuilderControl> = {}): BuilderControl {
  return {
    conversation: null,
    error: null,
    opening: false,
    sending: false,
    start: vi.fn(),
    send: vi.fn(),
    end: vi.fn(),
    ...more,
  };
}

function aSetup(more: Partial<BuilderSetup> = {}): BuilderSetup {
  return {
    folder: undefined,
    setFolder: vi.fn(),
    model: null,
    setModel: vi.fn(),
    models: [{ value: 'big', displayName: 'Big model' }],
    ...more,
  };
}

function aDocument(text = OLD) {
  return {
    model: null,
    text,
    dirty: false,
    apply: vi.fn(),
    undo: vi.fn(),
    redo: vi.fn(),
    saved: vi.fn(),
    reload: vi.fn(),
    replace: vi.fn<(next: string) => void>(),
  } satisfies WorkflowDocument;
}

describe('the assistant before a conversation — plan 38, B-13', () => {
  it('asks the folder and the model, and keeps "Start" off with the reason until a folder — S-65, S-66', async () => {
    const builder = aBuilder();
    const { rerender } = render(
      <BuilderPanel builder={builder} setup={aSetup()} document={aDocument()} />,
    );

    const start = screen.getByRole('button', { name: 'Start' });
    expect(start).toBeDisabled();
    expect(screen.getByText('Choose the folder before starting.')).toBeInTheDocument();
    expect(screen.getByRole('combobox', { name: 'Model' })).toBeDisabled();

    const setup = aSetup({ folder: '/srv/app' });
    rerender(<BuilderPanel builder={builder} setup={setup} document={aDocument()} />);
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Model' }), 'big');
    expect(setup.setModel).toHaveBeenCalledWith('big');
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(builder.start).toHaveBeenCalledWith('/srv/app', null);
  });

  it('says a refusal in words with the agent, keeping what was chosen — S-70', () => {
    render(
      <BuilderPanel
        builder={aBuilder({
          error: new AppError(
            'ENGINE_CAPABILITY_UNAVAILABLE',
            'engine.error.capabilityUnavailable',
            't',
            {
              engine: 'claude',
              capability: 'readOnly',
            },
          ),
        })}
        setup={aSetup({ folder: '/srv/app' })}
        document={aDocument()}
      />,
    );

    expect(screen.getByRole('alert')).not.toHaveTextContent('engine.error');
    expect(screen.getByRole('button', { name: 'Start' })).toBeEnabled();
  });
});

describe('a conversation under way — plan 38, B-13, B-14', () => {
  it('sends the request with the text of the editor on Enter, and breaks the line on Shift+Enter — S-67', async () => {
    const builder = aBuilder({ conversation: aConversation({ state: 'idle' }) });
    render(<BuilderPanel builder={builder} setup={aSetup()} document={aDocument()} />);

    const box = screen.getByRole('textbox', { name: 'Request' });
    await userEvent.type(box, 'one{Shift>}{Enter}{/Shift}two');
    expect(box).toHaveValue('one\ntwo');
    await userEvent.type(box, '{Enter}');

    expect(builder.send).toHaveBeenCalledWith('one\ntwo', OLD);
    expect(box).toHaveValue('');
  });

  it('turns the box off and says it is thinking, or fixing with the round — S-68', () => {
    const { rerender } = render(
      <BuilderPanel
        builder={aBuilder({ conversation: aConversation({ state: 'thinking' }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(screen.getByRole('textbox', { name: 'Request' })).toBeDisabled();
    expect(screen.getByRole('status')).toHaveTextContent('thinking');

    rerender(
      <BuilderPanel
        builder={aBuilder({ conversation: aConversation({ state: 'fixing', round: 2 }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Fixing the proposal (2 of 3)');
  });

  it('shows the reply in Markdown under the request, in order — S-69', () => {
    render(
      <BuilderPanel
        builder={aBuilder({
          conversation: aConversation({
            turns: [
              aTurn({ proposal: null }),
              aTurn({ id: 't2', prompt: 'second', reply: 'Two.', proposal: null }),
            ],
          }),
        })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );

    const items = screen.getAllByRole('listitem');
    expect(items[0]).toHaveTextContent('a notice');
    expect(within(items[0] as HTMLElement).getByText('one').tagName).toBe('STRONG');
    expect(items[1]).toHaveTextContent('second');
  });

  it('says why a turn failed, in words', () => {
    render(
      <BuilderPanel
        builder={aBuilder({
          conversation: aConversation({
            turns: [
              aTurn({
                status: 'failed',
                reply: null,
                proposal: null,
                failure: {
                  code: 'AGENT_UNAVAILABLE',
                  messageKey: 'workflow.builder.limitReached',
                  params: {},
                },
              }),
            ],
          }),
        })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );

    expect(screen.getByRole('alert')).toHaveTextContent('reached a limit of its account');
  });

  it('shows the diff and the state, applies as one edit without saving, and discards — S-71, S-72, S-73', async () => {
    const document = aDocument();
    const { unmount } = render(
      <BuilderPanel
        builder={aBuilder({ conversation: aConversation({ turns: [aTurn()] }) })}
        setup={aSetup()}
        document={document}
      />,
    );

    const proposal = screen.getByRole('article', { name: 'Proposal' });
    expect(within(proposal).getByText('The proposal passes the validation.')).toBeInTheDocument();
    await userEvent.click(within(proposal).getByRole('button', { name: 'Apply in the editor' }));
    expect(document.replace).toHaveBeenCalledWith(NEW);
    expect(document.saved).not.toHaveBeenCalled();
    await userEvent.click(within(proposal).getByRole('button', { name: 'Discard' }));
    expect(screen.queryByRole('article', { name: 'Proposal' })).toBeNull();
    unmount();
  });

  it('warns when the text changed after the request, and when the proposal has errors — S-74, S-75', async () => {
    const builder = aBuilder({ conversation: aConversation({ state: 'idle' }) });
    const document = aDocument();
    const { rerender } = render(
      <BuilderPanel builder={builder} setup={aSetup()} document={document} />,
    );
    await userEvent.type(screen.getByRole('textbox', { name: 'Request' }), 'p{Enter}');

    const answered = aBuilder({
      conversation: aConversation({
        turns: [
          aTurn({
            proposal: {
              yaml: NEW,
              valid: false,
              errors: [
                {
                  path: 'steps',
                  line: 1,
                  column: 1,
                  messageKey: 'workflow.error.required',
                  params: { field: 'steps' },
                },
              ],
              rounds: 3,
              graph: null,
            },
          }),
        ],
      }),
    });
    rerender(
      <BuilderPanel builder={answered} setup={aSetup()} document={aDocument(`${OLD}# mine\n`)} />,
    );

    expect(screen.getByText('The proposal still has errors (1).')).toBeInTheDocument();
    expect(screen.getByText(/applying replaces your changes/)).toBeInTheDocument();
    expect(screen.getByText(/apply it anyway/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply in the editor' })).toBeEnabled();
  });

  it('applies the same proposal once: the second click finds it applied — S-76', () => {
    render(
      <BuilderPanel
        builder={aBuilder({ conversation: aConversation({ turns: [aTurn()] }) })}
        setup={aSetup()}
        document={aDocument(NEW)}
      />,
    );

    expect(screen.getByRole('button', { name: 'Applied' })).toBeDisabled();
  });

  it('says why an ended conversation ended, and offers another — S-77', async () => {
    const builder = aBuilder({
      conversation: aConversation({ state: 'ended', endedReason: 'idle' }),
    });
    render(<BuilderPanel builder={builder} setup={aSetup()} document={aDocument()} />);

    expect(screen.getByRole('status')).toHaveTextContent('it stayed idle too long');
    expect(screen.queryByRole('textbox', { name: 'Request' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Start another' }));
    expect(builder.end).toHaveBeenCalled();
  });

  it('speaks Portuguese, names every control and passes axe — S-78', async () => {
    const { container } = render(
      <BuilderPanel
        builder={aBuilder({ conversation: aConversation({ turns: [aTurn()] }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
      'pt-BR',
    );

    expect(screen.getByRole('button', { name: 'Aplicar no editor' })).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Pedido' })).toBeInTheDocument();
    expect(await axe(container)).toHaveNoViolations();
  });
});

describe('the box, the ends and the refusals — plan 38, B-13', () => {
  it('sends by its button, never empty, and ends the conversation by "End"', async () => {
    const builder = aBuilder({ conversation: aConversation({ state: 'idle' }) });
    render(<BuilderPanel builder={builder} setup={aSetup()} document={aDocument()} />);

    const send = screen.getByRole('button', { name: 'Send' });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Request' }), '   {Enter}');
    expect(builder.send).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Request' }), 'two notices');
    await userEvent.click(send);
    expect(builder.send).toHaveBeenCalledWith('two notices', OLD);
    await userEvent.click(screen.getByRole('button', { name: 'End' }));
    expect(builder.end).toHaveBeenCalled();
  });

  it('says a conversation ended for no reason it knows as closed, and a refusal of a request in words', () => {
    const { rerender } = render(
      <BuilderPanel
        builder={aBuilder({ conversation: aConversation({ state: 'ended', endedReason: null }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('its session was closed');

    rerender(
      <BuilderPanel
        builder={aBuilder({
          conversation: aConversation({ state: 'ready' }),
          error: new AppError('WORKFLOW_BUILDER_BUSY', 'workflow.error.builderBusy', 't'),
        })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('still answering');
  });
});
