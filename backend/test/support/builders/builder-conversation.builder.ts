import type { BuilderTurn, Conversation } from '@application/workflow';

/** A request to the workflow assistant that waits for its answer — with what a test cares about. */
export function aBuilderTurn(overrides: Partial<BuilderTurn> = {}): BuilderTurn {
  return {
    id: 't1',
    prompt: 'p',
    intent: 'build',
    focus: null,
    attachments: [],
    at: new Date(0),
    status: 'pending',
    reply: null,
    proposal: null,
    failure: null,
    findings: [],
    sent: 1,
    ...overrides,
  };
}

/** A conversation with the workflow assistant, in English, over a workflow. */
export function aBuilderConversation(overrides: Partial<Conversation> = {}): Conversation {
  return {
    id: 'c1',
    userId: 'u1',
    purpose: 'build',
    workflowId: 'w1',
    workflowName: 'Review',
    failure: null,
    sessionId: 's1',
    workspace: '/srv/app',
    engine: null,
    model: null,
    effort: null,
    locale: 'en',
    state: 'ready',
    round: 0,
    endedReason: null,
    turns: [],
    contextSent: true,
    lastText: null,
    lastRaw: null,
    ...overrides,
  };
}
