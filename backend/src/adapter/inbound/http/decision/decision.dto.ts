import { z } from 'zod';

import { DECISION_ANSWER_LIMITS as ANSWER, DECISION_LIMITS } from '@remote-claude/contracts';
import type { DecisionBatchResultPayload, DecisionPagePayload } from '@remote-claude/contracts';

import { DECISION_BATCH_LIMIT } from '@application/decision';
import type { DecisionBatchOutcome, DecisionListing } from '@application/decision';
import { DECISION_BOUNDS } from '@domain/decision';
import type { DecisionAnswer } from '@domain/decision';
import { toDecisionPayload } from '../../decision.payload';

/** A decision's id, as a route names it: a ULID, or `permission:<requestId>`. */
export const decisionIdSchema = z
  .string()
  .min(1)
  .max(DECISION_LIMITS.id.maxLength)
  .regex(/^[A-Za-z0-9:_-]+$/);

/** What `GET /decisions` is asked. */
export const listDecisionsSchema = z
  .object({
    status: z.enum(['open', 'recent']).default('open'),
    cursor: z
      .string()
      .regex(/^\d{1,15}\.[0-9A-Za-z]{1,64}$/)
      .optional(),
  })
  .strict();

export type ListDecisionsDto = z.infer<typeof listDecisionsSchema>;

/**
 * What `POST /decisions/:id/answer` is sent — format only, with the bounds read from the generated
 * contract; whether it fits the questions is the domain's to say (`422`).
 */
/** The bounds of a `list` answer, as the domain says them (plan 34). */
const LIST_ITEMS_MAX = DECISION_BOUNDS.listItems;
const LIST_ITEM_MAX = DECISION_BOUNDS.listItem;

export const answerDecisionSchema = z
  .object({
    answers: z
      .array(
        z
          .object({
            questionId: z.string().min(1).max(ANSWER.questionId.maxLength),
            selected: z.array(z.string().min(1).max(64)).max(ANSWER.selected.maxItems),
            text: z.string().max(ANSWER.text.maxLength).optional(),
            other: z.string().max(ANSWER.other.maxLength).optional(),
            // The list approved, on a `list` (plan 34, B-08): its bounds are the domain's to check.
            items: z.array(z.string().max(LIST_ITEM_MAX)).max(LIST_ITEMS_MAX).optional(),
          })
          .strict(),
      )
      .min(1)
      .max(DECISION_LIMITS.questions.maxItems),
  })
  .strict();

export type AnswerDecisionDto = z.infer<typeof answerDecisionSchema>;

/** What `POST /decisions/answer-batch` is sent: the ids, 1 to 50 (D-14). */
export const answerDecisionBatchSchema = z
  .object({ ids: z.array(decisionIdSchema).min(1).max(DECISION_BATCH_LIMIT) })
  .strict();

export type AnswerDecisionBatchDto = z.infer<typeof answerDecisionBatchSchema>;

/** The answers of a body, as the domain reads them. */
export function answersOf(body: AnswerDecisionDto): readonly DecisionAnswer[] {
  return body.answers.map((answer) => ({
    questionId: answer.questionId,
    selected: answer.selected,
    text: answer.text ?? null,
    other: answer.other ?? null,
    ...(answer.items === undefined ? {} : { items: answer.items }),
  }));
}

export function toDecisionPagePayload(listing: DecisionListing): DecisionPagePayload {
  return {
    items: listing.items.map(toDecisionPayload),
    open: listing.open,
    nextCursor: listing.nextCursor,
  };
}

export function toBatchPayload(
  outcomes: readonly DecisionBatchOutcome[],
): DecisionBatchResultPayload {
  return {
    outcomes: outcomes.map((outcome) => ({
      id: outcome.id,
      outcome: outcome.outcome,
      decision: outcome.decision === null ? null : toDecisionPayload(outcome.decision),
    })),
  };
}
