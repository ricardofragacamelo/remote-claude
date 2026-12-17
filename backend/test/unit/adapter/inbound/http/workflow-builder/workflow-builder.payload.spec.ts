import { describe, expect, it } from 'vitest';

import { toConversationPayload } from '@adapter/inbound/http/workflow-builder/workflow-builder.payload';
import type { BuilderFailure } from '@application/workflow';
import {
  aBuilderConversation,
  aBuilderTurn,
} from '../../../../../support/builders/builder-conversation.builder';

describe('a conversation as the contract says it — plan 38, B-08; plan 39, B-07; plan 41, B-02', () => {
  it('says a proposal with no drawing — a text that is not YAML — with a null graph, and what it sent', () => {
    const payload = toConversationPayload(
      aBuilderConversation({
        turns: [
          aBuilderTurn({
            status: 'answered',
            reply: 'r',
            proposal: { yaml: 'not: [yaml', valid: false, errors: [], rounds: 3, graph: null },
            sent: 4,
          }),
        ],
      }),
    );

    expect(payload.turns[0]).toMatchObject({
      proposal: { yaml: 'not: [yaml', valid: false, rounds: 3, graph: null },
      failure: null,
      sent: 4,
    });
    expect(payload).toMatchObject({ maxRounds: 3, purpose: 'build', runId: null });
  });

  it('says what was asked, about which step, with which files, and what a review found — 41 · S-24', () => {
    const payload = toConversationPayload(
      aBuilderConversation({
        turns: [
          aBuilderTurn({
            intent: 'review',
            focus: 'hello',
            attachments: ['docs/plan.md'],
            findings: [{ severity: 'high', step: 'hello', text: 'no ceiling' }],
          }),
        ],
      }),
    );

    expect(payload.turns[0]).toMatchObject({
      intent: 'review',
      focus: 'hello',
      attachments: ['docs/plan.md'],
      findings: [{ severity: 'high', step: 'hello', text: 'no ceiling' }],
    });
  });

  it('names the run of a diagnosis, and no workflow of one that writes a new one — 41 · D-05, D-06', () => {
    const failure = { runId: 'r1' } as BuilderFailure;
    expect(
      toConversationPayload(aBuilderConversation({ purpose: 'diagnose', failure })),
    ).toMatchObject({ purpose: 'diagnose', runId: 'r1' });
    expect(
      toConversationPayload(aBuilderConversation({ purpose: 'create', workflowId: null })),
    ).toMatchObject({ purpose: 'create', workflowId: null });
  });
});
