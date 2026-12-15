import { describe, expect, it } from 'vitest';

import { toConversationPayload } from '@adapter/inbound/http/workflow-builder/workflow-builder.payload';
import type { Conversation } from '@application/workflow';

function aConversation(turns: Conversation['turns']): Conversation {
  return {
    id: 'c1',
    userId: 'u1',
    workflowId: 'w1',
    workflowName: 'Review',
    sessionId: 's1',
    workspace: '/srv/app',
    model: null,
    locale: 'en',
    state: 'ready',
    round: 0,
    endedReason: null,
    turns,
    contextSent: true,
    lastText: null,
  };
}

describe('a conversation as the contract says it — plan 38, B-08; plan 39, B-07', () => {
  it('says a proposal with no drawing — a text that is not YAML — with a null graph, and what it sent', () => {
    const payload = toConversationPayload(
      aConversation([
        {
          id: 't1',
          prompt: 'p',
          at: new Date(0),
          status: 'answered',
          reply: 'r',
          proposal: { yaml: 'not: [yaml', valid: false, errors: [], rounds: 3, graph: null },
          failure: null,
          sent: 4,
        },
      ]),
    );

    expect(payload.turns[0]).toMatchObject({
      proposal: { yaml: 'not: [yaml', valid: false, rounds: 3, graph: null },
      failure: null,
      sent: 4,
    });
    expect(payload.maxRounds).toBe(3);
  });
});
