import { AppError } from '@/shared/api/errors';
import type { Decision } from '../types/decision';

/**
 * How an answer sent from here ended, as the card says it (B-14):
 *
 * - `answered` — it went, or it had gone already: the same person answered, from here or the phone
 *   (D-16 — only the owner answers, so a 409 is "by you", and where says which screen);
 * - `gone` — withdrawn, cancelled or expired before it arrived (410);
 * - `invalid` — the answer does not fit (422): the draft stays;
 * - `failed` — the network or the server: nothing was answered, and the draft stays.
 */
export type AnswerEnd =
  | {
      readonly kind: 'answered';
      readonly decision: Decision | null;
      readonly from: 'web' | 'mobile' | null;
      readonly at: string | null;
      readonly byDeadline: boolean;
    }
  | { readonly kind: 'gone'; readonly reason: string }
  | { readonly kind: 'invalid' }
  | { readonly kind: 'failed'; readonly error: AppError };

/** The end an answer that went had. */
export function answeredEnd(decision: Decision): AnswerEnd {
  return {
    kind: 'answered',
    decision,
    from: decision.answeredFrom,
    at: decision.answeredAt,
    byDeadline: decision.answeredBy === 'deadline',
  };
}

/** The end a refusal stands for. */
export function refusedEnd(error: unknown): AnswerEnd {
  const failure =
    error instanceof AppError
      ? error
      : new AppError('INTERNAL_ERROR', 'common.error.unexpected', '-');
  const params = failure.params;

  switch (failure.code) {
    case 'DECISION_ALREADY_ANSWERED':
      return {
        kind: 'answered',
        decision: null,
        from:
          params['answeredFrom'] === 'mobile'
            ? 'mobile'
            : params['answeredFrom'] === 'web'
              ? 'web'
              : null,
        at: typeof params['answeredAt'] === 'string' ? params['answeredAt'] : null,
        byDeadline: params['answeredBy'] === 'deadline',
      };
    case 'DECISION_GONE':
      return {
        kind: 'gone',
        reason: typeof params['reason'] === 'string' ? params['reason'] : 'superseded',
      };
    case 'DECISION_ANSWER_INVALID':
      return { kind: 'invalid' };
    default:
      return { kind: 'failed', error: failure };
  }
}

/** The end a decision read from the server already has, when it is closed. */
export function endOf(decision: Decision): AnswerEnd | null {
  if (decision.status === 'answered') {
    return answeredEnd(decision);
  }

  return decision.status === 'open' ? null : { kind: 'gone', reason: decision.status };
}
