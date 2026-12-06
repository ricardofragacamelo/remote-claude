import type { DecisionViewPayload } from '@remote-claude/contracts';

import { aQuestionPayload } from './question';

/** One decision, as `GET /decisions` answers it, with everything a test does not care about defaulted. */
export function aDecisionPayload(
  id: string,
  overrides: Partial<DecisionViewPayload> = {},
): DecisionViewPayload {
  return {
    id,
    source: 'explicit',
    sourceRef: null,
    title: `Decision ${id}`,
    context: null,
    questions: [
      {
        id: 'q1',
        prompt: 'Which way?',
        kind: 'single',
        options: [
          {
            id: 'a',
            label: 'Left',
            description: null,
            consequence: null,
            needsText: false,
            prefill: null,
          },
          {
            id: 'b',
            label: 'Right',
            description: 'the safe one',
            consequence: 'deploys',
            needsText: false,
            prefill: null,
          },
        ],
        allowOther: false,
        recommendation: { option: 'b', why: 'it is tested', confidence: 'high' },
      },
    ],
    evidence: [],
    blocks: 'run',
    deadline: null,
    onDeadline: null,
    status: 'open',
    answer: [],
    answeredBy: null,
    answeredFrom: null,
    answeredByDeviceId: null,
    answeredAt: null,
    closedReason: null,
    seenAt: null,
    createdAt: '2026-12-06T12:00:00.000Z',
    session: null,
    permissionRequestId: null,
    request: null,
    ...overrides,
  };
}

/** A pending question of a session, projected into the box (D-02). */
export function aProjectedPayload(requestId: string, sessionId = 'ses-1'): DecisionViewPayload {
  return aDecisionPayload(`permission:${requestId}`, {
    source: 'question',
    title: '',
    questions: [],
    blocks: 'session',
    deadline: '2026-12-06T12:05:00.000Z',
    evidence: [
      { kind: 'session', ref: sessionId },
      { kind: 'folder', ref: '/srv/app' },
    ],
    session: sessionId,
    permissionRequestId: requestId,
    request: { requestId, expiresAt: '2026-12-06T12:05:00.000Z', ...aQuestionPayload() },
  });
}
