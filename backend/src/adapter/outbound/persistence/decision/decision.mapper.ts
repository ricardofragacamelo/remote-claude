import { UserId } from '@domain/auth';
import {
  DECISION_BLOCKS,
  DECISION_ON_DEADLINE,
  DECISION_STATUSES,
  Decision,
} from '@domain/decision';
import type {
  DecisionAnswer,
  DecisionAuthor,
  DecisionBlocks,
  DecisionChannel,
  DecisionEvidence,
  DecisionOnDeadline,
  DecisionQuestion,
  DecisionStatus,
} from '@domain/decision';
import type { decisions } from '@infra/database/schema';

type DecisionRow = typeof decisions.$inferSelect;
type DecisionInsert = typeof decisions.$inferInsert;

/**
 * Translation between the table and the entity (plan 31, B-05).
 *
 * The jsonb columns hold what the entity wrote — the shape is the contract's, checked when the
 * decision was opened — so they are read back as that shape. A text column the `CHECK`s keep in its
 * enumeration is read through the enumeration anyway: a value nobody knows reads as the safest one.
 */
export function toDecision(row: DecisionRow): Decision {
  return Decision.restore({
    id: row.id,
    userId: UserId.create(row.userId),
    idempotencyKey: row.idempotencyKey,
    source: row.source,
    sourceRef: row.sourceRef ?? null,
    title: row.title,
    // Only a decision the backend opened has them (plan 34, D-41).
    ...(row.titleKey === null ? {} : { titleKey: row.titleKey }),
    ...(row.titleParams === null ? {} : { titleParams: row.titleParams }),
    context: row.context,
    questions: row.questions as DecisionQuestion[],
    evidence: row.evidence as DecisionEvidence[],
    blocks: oneOf<DecisionBlocks>(DECISION_BLOCKS, row.blocks),
    deadline: row.deadline,
    onDeadline: oneOf<DecisionOnDeadline>(DECISION_ON_DEADLINE, row.onDeadline),
    status: oneOf<DecisionStatus>(DECISION_STATUSES, row.status) ?? 'expired',
    answer: row.answer as DecisionAnswer[],
    answeredBy: oneOf<DecisionAuthor>(['user', 'deadline'], row.answeredBy),
    answeredFrom: oneOf<DecisionChannel>(['web', 'mobile'], row.answeredFrom),
    answeredByDeviceId: row.answeredByDeviceId,
    answeredAt: row.answeredAt,
    closedReason: row.closedReason,
    closedAt: row.closedAt,
    seenAt: row.seenAt,
    remindersSent: row.remindersSent,
    createdAt: row.createdAt,
    // Only one that came with an imported run says it: a native decision reads as it was opened.
    ...(row.origin === 'imported' ? { origin: 'imported' as const } : {}),
  });
}

/** The row a decision is written as — whole, on opening. */
export function toDecisionRow(decision: Decision): DecisionInsert {
  const state = decision.snapshot();

  return {
    id: state.id,
    userId: state.userId.value,
    idempotencyKey: state.idempotencyKey,
    source: state.source,
    sourceRef: state.sourceRef === null ? null : { ...state.sourceRef },
    title: state.title,
    titleKey: state.titleKey ?? null,
    titleParams:
      state.titleParams === undefined || state.titleParams === null
        ? null
        : { ...state.titleParams },
    context: state.context,
    questions: [...state.questions],
    evidence: [...state.evidence],
    blocks: state.blocks,
    deadline: state.deadline,
    onDeadline: state.onDeadline,
    ...toDecisionChange(decision),
    seenAt: state.seenAt,
    remindersSent: state.remindersSent,
    createdAt: state.createdAt,
  };
}

/** What a change writes: everything that may move once a decision is open. */
export function toDecisionChange(
  decision: Decision,
): Pick<
  DecisionInsert,
  | 'status'
  | 'answer'
  | 'answeredBy'
  | 'answeredFrom'
  | 'answeredByDeviceId'
  | 'answeredAt'
  | 'closedReason'
  | 'closedAt'
> {
  const state = decision.snapshot();

  return {
    status: state.status,
    answer: [...state.answer],
    answeredBy: state.answeredBy,
    answeredFrom: state.answeredFrom,
    answeredByDeviceId: state.answeredByDeviceId,
    answeredAt: state.answeredAt,
    closedReason: state.closedReason,
    closedAt: state.closedAt,
  };
}

function oneOf<T extends string>(known: readonly string[], value: string | null): T | null {
  return value !== null && known.includes(value) ? (value as T) : null;
}
