import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { axe } from 'jest-axe';
import type { Envelope } from '@remote-claude/contracts';

import { BuilderComposer } from '@/features/workflow-editor/components/BuilderComposer';
import { liveSessionStoreOf } from '@/features/session';
import { api } from '@/shared/api/api';
import { wsClient } from '@/shared/api/ws';
import { AppError } from '@/shared/api/errors';
import { aToolCall } from '../../../support/canonical-tool';
import { DEFAULTS, MODELS } from '../../../support/claude-settings';
import { anEngineList } from '../../../support/engines';
import { render } from '../../../support/render';
import {
  aBuilder,
  aBuilderTurn,
  aConversation,
  aDocument as aText,
  aSetup,
  Panel,
} from '../../../support/workflow-builder';
import type { BuilderTurn } from '../../../support/workflow-builder';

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
    if (path.includes('/models')) {
      return Promise.resolve({ models: MODELS }) as never;
    }
    if (path.includes('/defaults')) {
      return Promise.resolve(DEFAULTS) as never;
    }
    return Promise.resolve({ folders: [] }) as never;
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

type Turn = BuilderTurn;

function aTurn(more: Partial<Turn> = {}): Turn {
  return aBuilderTurn({
    proposal: { yaml: NEW, valid: true, errors: [], rounds: 0, graph: null },
    ...more,
  });
}

/** A frame of the session `s1`, numbered. */
function live(type: string, seq: number): Envelope {
  return {
    v: 1,
    id: `f${String(seq)}`,
    kind: 'event',
    type,
    ts: 'x',
    sessionId: 's1',
    seq,
  } as Envelope;
}

let seqs = 0;
function said(messageId: string, role: 'user' | 'assistant', text: string): Envelope {
  seqs += 1;
  return {
    ...live('message.completed', seqs),
    payload: { messageId, role, content: [{ type: 'text', text }] },
  } as Envelope;
}

/** What the session `s1` said, put in its store — what its attach brings live. */
function feed(...frames: readonly Envelope[]): void {
  const store = liveSessionStoreOf('s1');
  act(() => {
    for (const frame of frames) {
      store.getState().apply(frame);
    }
  });
}

const aDocument = (text = OLD) => aText(text);

describe('the assistant before a conversation — plan 38, B-13', () => {
  it('asks the folder and the agent, and keeps "Start" off with the reason until a folder — S-65, S-66', async () => {
    const builder = aBuilder();
    const { rerender } = render(
      <Panel builder={builder} setup={aSetup()} document={aDocument()} />,
    );

    const start = screen.getByRole('button', { name: 'Start' });
    expect(start).toBeDisabled();
    expect(screen.getByText('Choose the folder before starting.')).toBeInTheDocument();
    expect(screen.getByRole('group', { name: 'The agent of the session' })).toBeInTheDocument();

    const agent = { engine: 'claude', model: null, effort: 'high' };
    const setup = aSetup({ folder: '/srv/app', agent });
    rerender(<Panel builder={builder} setup={setup} document={aDocument()} />);
    await screen.findByRole('option', { name: 'Sonnet' });
    await userEvent.selectOptions(screen.getByRole('combobox', { name: 'Model' }), 'sonnet');
    expect(setup.setAgent).toHaveBeenCalledWith({
      engine: 'claude',
      model: 'sonnet',
      effort: 'high',
    });
    await userEvent.click(screen.getByRole('button', { name: 'Start' }));
    expect(builder.start).toHaveBeenCalledWith('/srv/app', agent);
  });

  it('says a refusal in words with the agent, keeping what was chosen — S-70', () => {
    render(
      <Panel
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
    render(<Panel builder={builder} setup={aSetup()} document={aDocument()} />);

    const box = screen.getByRole('textbox', { name: 'Request' });
    await userEvent.type(box, 'one{Shift>}{Enter}{/Shift}two');
    expect(box).toHaveValue('one\ntwo');
    await userEvent.type(box, '{Enter}');

    expect(builder.send).toHaveBeenCalledWith({ prompt: 'one\ntwo' }, OLD);
    expect(box).toHaveValue('');
  });

  it('keeps the box open and says it is thinking, or fixing with the round — S-68', () => {
    const { rerender } = render(
      <Panel
        builder={aBuilder({ conversation: aConversation({ state: 'thinking' }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    // The person may write while it answers: what they send waits for the answer to end.
    expect(screen.getByRole('textbox', { name: 'Request' })).toBeEnabled();
    expect(screen.getByRole('status')).toHaveTextContent('thinking');
    expect(screen.getByRole('button', { name: 'Send next' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Stop' })).toBeVisible();
    expect(screen.getByText(/goes when this answer ends/)).toBeVisible();

    rerender(
      <Panel
        builder={aBuilder({ conversation: aConversation({ state: 'fixing', round: 2 }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Fixing the proposal (2 of 3)');
  });

  it('names the agent of the conversation in its heading, "The default" where none was chosen', async () => {
    const { rerender } = render(
      <Panel
        builder={aBuilder({ conversation: aConversation() })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    const column = screen.getByRole('region', { name: 'Workflow assistant' });
    expect(await within(column).findByText('Claude')).toBeVisible();
    expect(within(column).getAllByText('The default')).toHaveLength(2);

    rerender(
      <Panel
        builder={aBuilder({
          conversation: aConversation({ engine: 'other', model: 'tiny', effort: 'xhigh' }),
        })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(within(column).getByText('Other Agent')).toBeVisible();
    expect(within(column).getByText('tiny')).toBeVisible();
    expect(within(column).getByText('Extra high')).toBeVisible();
    expect(within(column).queryByText('The default')).toBeNull();

    rerender(
      <Panel
        builder={aBuilder({ conversation: aConversation({ effort: 'turbo' }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(within(column).getByText('turbo')).toBeVisible();
  });

  it('queues what is sent while it answers, removes one on request, and sends the rest one by one once it ends', async () => {
    const user = userEvent.setup();
    const builder = aBuilder({ conversation: aConversation({ state: 'thinking' }) });
    const { rerender } = render(
      <Panel builder={builder} setup={aSetup()} document={aDocument('the text')} />,
    );
    const box = screen.getByRole('textbox', { name: 'Request' });
    for (const words of ['first refinement', 'second refinement', 'third refinement']) {
      await user.type(box, words);
      await user.click(screen.getByRole('button', { name: 'Send next' }));
    }
    const queue = screen.getByRole('region', { name: 'Waiting to send' });
    expect(within(queue).getAllByRole('listitem')).toHaveLength(3);
    expect(builder.send).not.toHaveBeenCalled();
    await user.click(within(queue).getAllByRole('button', { name: 'Remove from the queue' })[1]!);
    expect(
      within(queue)
        .getAllByRole('listitem')
        .map((item) => item.textContent),
    ).toEqual(['first refinement', 'third refinement']);

    // The answer ends: the first goes, with the text of the editor; the next waits for its answer.
    rerender(<Panel builder={builder} setup={aSetup()} document={aDocument('the text')} />);
    const idle = { ...builder, conversation: aConversation() };
    rerender(<Panel builder={idle} setup={aSetup()} document={aDocument('the text')} />);
    expect(builder.send).toHaveBeenCalledTimes(1);
    expect(builder.send).toHaveBeenLastCalledWith({ prompt: 'first refinement' }, 'the text');
    rerender(<Panel builder={idle} setup={aSetup()} document={aDocument('the text')} />);
    expect(builder.send).toHaveBeenCalledTimes(1);

    const answering = { ...builder, conversation: aConversation({ state: 'thinking' }) };
    rerender(<Panel builder={answering} setup={aSetup()} document={aDocument('the text')} />);
    rerender(<Panel builder={idle} setup={aSetup()} document={aDocument('the text')} />);
    expect(builder.send).toHaveBeenCalledTimes(2);
    expect(builder.send).toHaveBeenLastCalledWith({ prompt: 'third refinement' }, 'the text');
    expect(screen.queryByRole('region', { name: 'Waiting to send' })).toBeNull();
  });

  it('stops the queue when a request fails to go, and sends the next one written by hand at once', async () => {
    const user = userEvent.setup();
    const builder = aBuilder({ conversation: aConversation({ state: 'thinking' }) });
    const { rerender } = render(
      <Panel builder={builder} setup={aSetup()} document={aDocument()} />,
    );
    await user.type(screen.getByRole('textbox', { name: 'Request' }), 'waits');
    await user.click(screen.getByRole('button', { name: 'Send next' }));

    const failed = {
      ...builder,
      conversation: aConversation(),
      error: new AppError('WORKFLOW_BUILDER_BUSY', 'workflow.error.builderBusy', 't'),
    };
    rerender(<Panel builder={failed} setup={aSetup()} document={aDocument()} />);
    expect(builder.send).not.toHaveBeenCalled();
    expect(screen.getByRole('region', { name: 'Waiting to send' })).toBeVisible();

    await user.type(screen.getByRole('textbox', { name: 'Request' }), 'now');
    await user.click(screen.getByRole('button', { name: 'Send' }));
    expect(builder.send).toHaveBeenCalledWith({ prompt: 'now' }, expect.any(String));

    // Ended: nothing waits any longer.
    rerender(
      <Panel
        builder={{
          ...failed,
          conversation: aConversation({ state: 'ended', endedReason: 'idle' }),
        }}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(screen.queryByRole('region', { name: 'Waiting to send' })).toBeNull();
  });

  it('shows the request of each turn where its prompt was, the reply before the next, and the last reply below — S-69, S-84', () => {
    feed(
      said('u1', 'user', 'the composed context of the first'),
      said('a1', 'assistant', 'Looking.'),
      said('u2', 'user', 'the composed errors'),
      said('u3', 'user', 'the composed second request'),
      said('u4', 'user', 'a prompt nobody counted'),
    );
    render(
      <Panel
        builder={aBuilder({
          conversation: aConversation({
            turns: [
              aTurn({ proposal: null, sent: 2 }),
              aTurn({ id: 't2', prompt: 'second', reply: 'Two.', proposal: null }),
            ],
          }),
        })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );

    const column = screen.getByRole('region', { name: 'Workflow assistant' });
    expect(column).not.toHaveTextContent('composed');
    expect(column).toHaveTextContent('a notice');
    expect(column).toHaveTextContent('Looking.');
    expect(column).toHaveTextContent('Fixing the proposal (1 of 3)');
    expect(within(column).getByText('one').tagName).toBe('STRONG');
    expect(column).toHaveTextContent('second');
    expect(column).toHaveTextContent('Two.');
    expect(column).toHaveTextContent('A prompt of the editor');
    const text = column.textContent ?? '';
    expect(text.indexOf('a notice')).toBeLessThan(text.indexOf('Looking.'));
    expect(text.indexOf('Here is')).toBeLessThan(text.indexOf('second'));
  });

  it('shows the work of the agent live, its tools too, before any proposal — S-89', () => {
    feed(said('u1', 'user', 'composed'), said('a1', 'assistant', 'Reading the folder first.'), {
      ...live('tool.started', (seqs += 1)),
      payload: {
        toolUseId: 't1',
        ...aToolCall('Read', { file_path: '/srv/app/docs/plan.md' }, '/srv/app'),
      },
    } as Envelope);
    render(
      <Panel
        builder={aBuilder({
          conversation: aConversation({
            state: 'thinking',
            turns: [aTurn({ status: 'pending', reply: null, proposal: null })],
          }),
        })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    const column = screen.getByRole('region', { name: 'Workflow assistant' });
    expect(column).toHaveTextContent('Reading the folder first.');
    expect(column).toHaveTextContent('docs/plan.md');
    expect(screen.queryByRole('button', { name: 'Apply in the editor' })).toBeNull();
  });

  it('says what the agent does now and for how long, under "thinking", while its turn runs', () => {
    feed(
      {
        ...live('session.statusChanged', (seqs += 1)),
        ts: new Date().toISOString(),
        payload: { status: 'running' },
      } as Envelope,
      {
        ...live('tool.started', (seqs += 1)),
        payload: {
          toolUseId: 't9',
          ...aToolCall('Read', { file_path: '/srv/app/docs/plan.md' }, '/srv/app'),
        },
      } as Envelope,
    );
    render(
      <Panel
        builder={aBuilder({
          conversation: aConversation({
            state: 'thinking',
            turns: [aTurn({ status: 'pending', reply: null, proposal: null })],
          }),
        })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    const working = document.querySelector('[data-working-indicator]');
    expect(working).not.toBeNull();
    expect(working).toHaveTextContent(/plan\.md|Read/);
    expect(screen.getByText(/is thinking/)).toBeVisible();
  });

  it('says why a turn failed, in words', () => {
    render(
      <Panel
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
      <Panel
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

  it('warns when the text changed after the request, and when the proposal has errors — S-74, S-75', () => {
    const answered = aBuilder({
      sentText: OLD,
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
    render(<Panel builder={answered} setup={aSetup()} document={aDocument(`${OLD}# mine\n`)} />);

    expect(screen.getByText('The proposal still has errors (1).')).toBeInTheDocument();
    expect(screen.getByText(/applying replaces your changes/)).toBeInTheDocument();
    expect(screen.getByText(/apply it anyway/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Apply in the editor' })).toBeEnabled();
  });

  it('applies the same proposal once: the second click finds it applied — S-76', () => {
    render(
      <Panel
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
    render(<Panel builder={builder} setup={aSetup()} document={aDocument()} />);

    expect(screen.getByRole('status')).toHaveTextContent('it stayed idle too long');
    expect(screen.queryByRole('textbox', { name: 'Request' })).toBeNull();
    await userEvent.click(screen.getByRole('button', { name: 'Start another' }));
    expect(builder.end).toHaveBeenCalled();
  });

  it('speaks Portuguese, names every control and passes axe — S-78', async () => {
    const { container } = render(
      <Panel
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
    render(<Panel builder={builder} setup={aSetup()} document={aDocument()} />);

    const send = screen.getByRole('button', { name: 'Send' });
    expect(send).toBeDisabled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Request' }), '   {Enter}');
    expect(builder.send).not.toHaveBeenCalled();
    await userEvent.type(screen.getByRole('textbox', { name: 'Request' }), 'two notices');
    await userEvent.click(send);
    expect(builder.send).toHaveBeenCalledWith({ prompt: 'two notices' }, OLD);
    // "End" sits in the heading, and asks first (plan 39, D-13, S-91).
    await userEvent.click(screen.getByRole('button', { name: 'End' }));
    await userEvent.click(screen.getByRole('button', { name: 'Keep talking' }));
    expect(builder.end).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole('button', { name: 'End' }));
    const asked = screen.getByRole('dialog', { name: 'End the conversation?' });
    await userEvent.click(within(asked).getByRole('button', { name: 'End' }));
    expect(builder.end).toHaveBeenCalledOnce();
  });

  it('stops the turn in course by its session — S-91', async () => {
    const command = vi.spyOn(wsClient, 'command').mockReturnValue(true);
    render(
      <Panel
        builder={aBuilder({ conversation: aConversation({ state: 'thinking' }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    await userEvent.click(screen.getByRole('button', { name: 'Stop' }));
    expect(command).toHaveBeenCalledWith('session.interrupt', { sessionId: 's1' });
  });

  it('says a conversation the server forgot, and starts another — S-87', async () => {
    const builder = aBuilder({ gone: true });
    render(<Panel builder={builder} setup={aSetup()} document={aDocument()} />);
    expect(screen.getByRole('status')).toHaveTextContent('the server restarted');
    await userEvent.click(screen.getByRole('button', { name: 'Start another' }));
    expect(builder.end).toHaveBeenCalledOnce();
  });

  it('says a conversation ended for no reason it knows as closed, and a refusal of a request in words', () => {
    const { rerender } = render(
      <Panel
        builder={aBuilder({ conversation: aConversation({ state: 'ended', endedReason: null }) })}
        setup={aSetup()}
        document={aDocument()}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('its session was closed');

    rerender(
      <Panel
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

describe('a request made ready elsewhere — plan 39, S-93', () => {
  it('puts the problems in the box without sending them, and a new one again', async () => {
    const onSend = vi.fn();
    const { rerender } = render(
      <BuilderComposer
        disabled={false}
        onSend={onSend}
        draft={{ text: 'Fix these problems', nonce: 1 }}
      />,
    );
    const box = screen.getByRole('textbox', { name: 'Request' });
    expect(box).toHaveValue('Fix these problems');
    expect(onSend).not.toHaveBeenCalled();

    await userEvent.setup().type(box, ' now');
    rerender(
      <BuilderComposer
        disabled={false}
        onSend={onSend}
        draft={{ text: 'Fix these problems', nonce: 1 }}
      />,
    );
    expect(box).toHaveValue('Fix these problems now');
    rerender(
      <BuilderComposer disabled={false} onSend={onSend} draft={{ text: 'Others', nonce: 2 }} />,
    );
    expect(box).toHaveValue('Others');
  });
});
