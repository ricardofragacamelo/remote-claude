import type {
  DecisionBatchResultPayload,
  DecisionPagePayload,
  DecisionViewPayload,
} from '@remote-claude/contracts';

import { requestFromPayload } from '@/features/permission';
import { api } from '@/shared/api/api';
import type {
  BatchResult,
  Decision,
  DecisionAnswer,
  DecisionBox,
  DecisionKey,
  DecisionQuestion,
  DecisionQuestionKind,
  RecentDecisions,
} from '../types/decision';

/** The kinds this build draws; any other is shown, never answered here (R-06). */
const KINDS = new Set<string>(['single', 'multi', 'confirm', 'text', 'list']);
const CONFIDENCES = new Set<string>(['low', 'medium', 'high']);
const BLOCKS = new Set<string>(['run', 'item', 'session']);

/** A text the backend wrote as a key, or `null` when it wrote the text itself. */
function keyOf(
  key: string | null | undefined,
  params: Readonly<Record<string, unknown>> | undefined,
): DecisionKey | null {
  return key === null || key === undefined || key === '' ? null : { key, params: params ?? {} };
}

function questionOf(question: DecisionViewPayload['questions'][number]): DecisionQuestion {
  const recommendation = question.recommendation;

  return {
    id: question.id,
    prompt: question.prompt,
    promptKey: keyOf(question.promptKey, question.promptParams),
    kind: KINDS.has(question.kind) ? (question.kind as DecisionQuestionKind) : null,
    options: question.options.map((option) => ({
      id: option.id,
      label: option.label,
      description: option.description,
      consequence: option.consequence,
      needsText: option.needsText,
      prefill: option.prefill,
      labelKey: option.labelKey ?? null,
      consequenceKey: option.consequenceKey ?? null,
    })),
    allowOther: question.allowOther,
    items: question.items ?? [],
    itemsNotice: question.itemsNotice ?? null,
    itemsMax: question.itemsMax ?? null,
    recommendation:
      recommendation === null
        ? null
        : {
            option: recommendation.option ?? null,
            options: recommendation.options ?? [],
            text: recommendation.text ?? null,
            why: recommendation.why,
            confidence: CONFIDENCES.has(recommendation.confidence)
              ? (recommendation.confidence as 'low' | 'medium' | 'high')
              : 'low',
          },
  };
}

/** One answer as the screen reads it: what is absent is `null`. */
function answerOf(answer: DecisionViewPayload['answer'][number]): DecisionAnswer {
  return {
    questionId: answer.questionId,
    other: answer.other ?? null,
    text: answer.text ?? null,
    selected: answer.selected,
    items: answer.items ?? null,
  };
}

/** One answer as the route takes it: what is absent is left out, never sent as `null`. */
function wireAnswer(answer: DecisionAnswer): Readonly<Record<string, unknown>> {
  const given = Object.entries({
    other: answer.other,
    text: answer.text,
    items: answer.items === null ? null : [...answer.items],
  }).filter(([, value]) => value !== null);

  return {
    questionId: answer.questionId,
    selected: [...answer.selected],
    ...Object.fromEntries(given),
  };
}

/**
 * The feature's model of a decision. This is where the shape of the backend stops existing; a
 * projected request becomes the session's own `PermissionRequest`, with no frame yet — answering
 * attaches the session and takes the frame then (D-26).
 */
export function toDecision(payload: DecisionViewPayload): Decision {
  return {
    id: payload.id,
    source: payload.source,
    sourceRef: payload.sourceRef,
    title: payload.title,
    titleKey: keyOf(payload.titleKey, payload.titleParams),
    context: payload.context,
    questions: payload.questions.map(questionOf),
    evidence: payload.evidence.map((item) => ({ kind: item.kind, ref: item.ref })),
    blocks: BLOCKS.has(payload.blocks ?? '') ? (payload.blocks as Decision['blocks']) : null,
    deadline: payload.deadline,
    status: payload.status as Decision['status'],
    answer: payload.answer.map(answerOf),
    answeredBy: payload.answeredBy as Decision['answeredBy'],
    answeredFrom: payload.answeredFrom as Decision['answeredFrom'],
    answeredAt: payload.answeredAt,
    closedReason: payload.closedReason,
    seenAt: payload.seenAt,
    createdAt: payload.createdAt,
    session: payload.session,
    request: payload.request === null ? null : requestFromPayload(payload.request, ''),
  };
}

/** What waits for this person, in the order of the box (D-15, D-25), and how many. */
export async function fetchOpenDecisions(): Promise<DecisionBox> {
  const page = await api.get<DecisionPagePayload>('/decisions?status=open');

  return { items: page.items.map(toDecision), open: page.open };
}

/** The closed ones, newest first. */
export async function fetchRecentDecisions(cursor: string | null): Promise<RecentDecisions> {
  const search = new URLSearchParams({ status: 'recent' });
  if (cursor !== null) {
    search.set('cursor', cursor);
  }
  const page = await api.get<DecisionPagePayload>(`/decisions?${search.toString()}`);

  return { items: page.items.map(toDecision), nextCursor: page.nextCursor };
}

/** One decision, open or with how it ended. */
export async function fetchDecision(id: string): Promise<Decision> {
  return toDecision(await api.get<DecisionViewPayload>(`/decisions/${encodeURIComponent(id)}`));
}

/**
 * Answers a decision.
 *
 * @throws {import('@/shared/api/errors').AppError} `DECISION_ALREADY_ANSWERED` with who won,
 *   `DECISION_GONE` with why, `DECISION_ANSWER_INVALID`, `NETWORK_UNREACHABLE`
 */
export async function answerDecision(
  id: string,
  answers: readonly DecisionAnswer[],
): Promise<Decision> {
  const body = { answers: answers.map(wireAnswer) };

  return toDecision(
    await api.post<DecisionViewPayload>(`/decisions/${encodeURIComponent(id)}/answer`, body),
  );
}

/** Marks a decision seen (D-11); the server keeps the first time, and ignores a projected one. */
export async function markDecisionSeen(id: string): Promise<void> {
  await api.post<undefined>(`/decisions/${encodeURIComponent(id)}/seen`, {});
}

/** "Accept every recommendation" (D-14): each by its own outcome. */
export async function answerRecommended(ids: readonly string[]): Promise<readonly BatchResult[]> {
  const result = await api.post<DecisionBatchResultPayload>('/decisions/answer-batch', {
    ids: [...ids],
  });

  return result.outcomes.map((outcome) => ({
    id: outcome.id,
    outcome: outcome.outcome as BatchResult['outcome'],
    decision: outcome.decision === null ? null : toDecision(outcome.decision),
  }));
}
