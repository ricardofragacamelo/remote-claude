import { useCallback, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { answersOf } from '../lib/decision-answers';
import { answeredEnd, refusedEnd } from '../lib/decision-outcome';
import type { AnswerEnd } from '../lib/decision-outcome';
import { answerDecision } from '../services/decision.service';
import { useDecisionDrafts } from '../store/decision-drafts.store';
import type { Decision, DecisionDraft } from '../types/decision';
import { applyChange } from './decision-cache';

/** Answering one decision from a card. */
export interface DecisionAnswering {
  readonly answering: boolean;
  /** How the last answer from here ended; `null` before any. */
  readonly end: AnswerEnd | null;
  answer(draft: DecisionDraft): void;
}

/**
 * Sends the answer of a card (B-14). Answered — from here, or already from the phone (D-16) — the
 * draft goes and the box is told; withdrawn, the card says so; refused or failed, the draft stays for
 * the person to try again.
 */
export function useAnswerDecision(decision: Decision): DecisionAnswering {
  const client = useQueryClient();
  const forget = useDecisionDrafts((state) => state.forget);
  const [answering, setAnswering] = useState(false);
  const [end, setEnd] = useState<AnswerEnd | null>(null);

  const answer = useCallback(
    (draft: DecisionDraft) => {
      setAnswering(true);
      answerDecision(decision.id, answersOf(decision, draft))
        .then((answered) => {
          applyChange(client, 'answered', answered);
          forget(decision.id);
          setEnd(answeredEnd(answered));
        })
        .catch((error: unknown) => {
          const refused = refusedEnd(error);
          if (refused.kind === 'answered' || refused.kind === 'gone') {
            forget(decision.id);
          }
          setEnd(refused);
        })
        .finally(() => {
          setAnswering(false);
        });
    },
    [client, decision, forget],
  );

  return { answering, end, answer };
}
