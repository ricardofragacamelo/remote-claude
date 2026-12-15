import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import type { Envelope } from '@remote-claude/contracts';

import { Conversation } from '@/features/session';
import { readEvent, SILENT } from '@/features/session/services/conversation-reducer';
import type { Conversation as ConversationState } from '@/features/session/types/live-session';
import { aToolCall } from '../../../support/canonical-tool';
import { renderRouted, translator } from '../../../support/render';

const t = translator('en');
const T0 = '2026-12-15T12:00:00.000Z';
const REQUEST = 'the request of the person';

function frame(type: string, payload: Record<string, unknown>): Envelope {
  return {
    v: 1,
    id: `f-${type}-${String(payload['messageId'] ?? payload['toolUseId'])}`,
    kind: 'event',
    type,
    ts: T0,
    payload,
  } as Envelope;
}

const said = (messageId: string, role: 'user' | 'assistant', text: string) =>
  frame('message.completed', { messageId, role, content: [{ type: 'text', text }] });

/** Two prompts, the agent's work between them, and the structured answer at the end. */
function aConversation(): ConversationState {
  return [
    said('u1', 'user', 'the whole composed context'),
    said('a1', 'assistant', 'Reading the folder.'),
    frame('tool.started', {
      toolUseId: 't1',
      ...aToolCall('Read', { file_path: '/srv/app/a.ts' }),
    }),
    frame('tool.completed', { toolUseId: 't1', status: 'succeeded' }),
    said('u2', 'user', 'the errors composed by the backend'),
    frame('tool.started', { toolUseId: 't2', ...aToolCall('StructuredOutput', { reply: 'r' }) }),
    frame('tool.completed', { toolUseId: 't2', status: 'succeeded' }),
  ].reduce(readEvent, SILENT);
}

function show(props: Partial<Parameters<typeof Conversation>[0]> = {}) {
  return renderRouted(
    <Conversation
      conversation={aConversation()}
      isPartial={false}
      folder="/srv/app"
      sessionId="s-1"
      reference={null}
      {...props}
    />,
  );
}

describe('a conversation drawn by whoever embeds it — plan 39, B-16', () => {
  it('draws the messages, the tools and the answer as the folders do — S-79, S-82', async () => {
    show();
    expect(await screen.findByText('Reading the folder.')).toBeVisible();
    expect(screen.getByText('the whole composed context')).toBeVisible();
    // The structured answer is a line of its own, with the core's words — never the engine's name.
    expect(screen.getByText(t('sessions.tool.answer'))).toBeVisible();
    expect(screen.queryByText('StructuredOutput')).toBeNull();
  });

  it('draws each prompt by its place, as the embedder says, or as usual — S-80', async () => {
    const seen: number[] = [];
    show({
      promptView: (_message, ordinal) => {
        seen.push(ordinal);
        return ordinal === 0 ? <p>{REQUEST}</p> : undefined;
      },
    });
    expect(await screen.findByText(REQUEST)).toBeVisible();
    expect(screen.queryByText('the whole composed context')).toBeNull();
    expect(screen.getByText('the errors composed by the backend')).toBeVisible();
    expect(new Set(seen)).toEqual(new Set([0, 1]));
  });

  it('leaves out the kinds it is told to, and only those — S-81', async () => {
    show({ hiddenKinds: new Set(['answer']) });
    expect(await screen.findByText('Reading the folder.')).toBeVisible();
    expect(screen.queryByText(t('sessions.tool.answer'))).toBeNull();
    expect(document.body).toHaveTextContent('a.ts');
  });
});
