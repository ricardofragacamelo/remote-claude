import { UserId } from '@domain/auth';
import { Decision } from '@domain/decision';
import type {
  DecisionOpening,
  DecisionOption,
  DecisionQuestion,
  DecisionQuestionKind,
  DecisionRecommendation,
} from '@domain/decision';
import type { PendingPermission } from '@application/decision';

/** The owner of the decisions a test opens. */
export const DECISION_OWNER = UserId.create('auth|owner');

/** Somebody else, whose decisions the owner never sees. */
export const DECISION_STRANGER = UserId.create('auth|stranger');

/** The instant a test opens its decisions at. */
export const DECISION_NOW = new Date('2026-12-06T12:00:00.000Z');

/** One option, with everything a test does not care about defaulted. */
export function anOption(id: string, overrides: Partial<DecisionOption> = {}): DecisionOption {
  return {
    id,
    label: `Option ${id}`,
    description: null,
    consequence: null,
    needsText: false,
    prefill: null,
    ...overrides,
  };
}

/** One question of each kind: `single` and `multi` with three options, the other two with none. */
export function aQuestion(
  kind: DecisionQuestionKind = 'single',
  overrides: Partial<DecisionQuestion> = {},
): DecisionQuestion {
  const choice = kind === 'single' || kind === 'multi';

  return {
    id: 'q1',
    prompt: 'Which way?',
    kind,
    options: choice ? [anOption('a'), anOption('b'), anOption('c')] : [],
    allowOther: false,
    recommendation: null,
    ...overrides,
  };
}

/** A recommendation with a reason and a confidence. */
export function recommending(
  fields: Omit<DecisionRecommendation, 'why' | 'confidence'>,
): DecisionRecommendation {
  return { why: 'the safest', confidence: 'high', ...fields };
}

/** An opening of one `single` question, with everything a test does not care about defaulted. */
export function anOpening(overrides: Partial<DecisionOpening> = {}): DecisionOpening {
  return {
    userId: DECISION_OWNER,
    source: 'explicit',
    sourceRef: null,
    idempotencyKey: 'key-1',
    title: 'Pick a way',
    context: null,
    questions: [aQuestion('single', { recommendation: recommending({ option: 'b' }) })],
    evidence: [],
    blocks: 'run',
    deadline: null,
    onDeadline: null,
    ...overrides,
  };
}

/** An open decision. */
export function aDecision(
  id = '01J0DEC0000000000000000001',
  overrides: Partial<DecisionOpening> = {},
  at: Date = DECISION_NOW,
): Decision {
  return Decision.open(id, anOpening(overrides), at);
}

/** A pending permission request, as the box projects it. */
export function aPendingPermission(overrides: Partial<PendingPermission> = {}): PendingPermission {
  return {
    requestId: 'request-1',
    sessionId: '01J0ABCDEFGHJKMNPQRSTVWXYZ',
    userId: DECISION_OWNER.value,
    folder: '/srv/app',
    kind: 'question',
    requestedAt: new Date('2026-12-06T11:59:00.000Z'),
    expiresAt: new Date('2026-12-06T12:05:00.000Z'),
    payload: { requestId: 'request-1', title: 'permission.tool.question' },
    ...overrides,
  };
}
