import { useCallback, useState } from 'react';

import { useClock } from '@/shared/hooks/useClock';
import { answerFromAfar, extendFromAfar } from '../services/remote-answer.service';
import type { RemoteAnswerEnd } from '../services/remote-answer.service';
import type { PermissionRequest, QuestionDraft } from '../types/permission';
import type { PermissionQueue } from './usePermissionQueue';

/** What the card of a request of another session takes, answered from afar (plan 31, D-26). */
export interface RemoteAnswer extends Pick<
  PermissionQueue,
  'answer' | 'extend' | 'drafts' | 'saveDraft' | 'answerQuestion' | 'declineQuestion'
> {
  /** The request, marked answering while an answer is on its way. */
  readonly request: PermissionRequest;
  readonly remainingMs: number;
  /** How the last answer ended; `null` before any. */
  readonly end: RemoteAnswerEnd | null;
}

/** What the agent is told when a person refuses from the decision box. */
const REFUSED_FROM_BOX = 'refused from the decision box';

/** What the agent is told when a person chose not to answer its question, and wrote nothing. */
const DECLINED_FROM_BOX = 'The user chose not to answer the question.';

/**
 * Answers a request of a session that is not on screen, with the session's own card (plan 31, B-12):
 * the same handlers the queue of a session gives, attaching the session only to answer (D-26).
 */
export function useRemoteAnswer(sessionId: string, request: PermissionRequest): RemoteAnswer {
  const [answering, setAnswering] = useState(false);
  const [end, setEnd] = useState<RemoteAnswerEnd | null>(null);
  const [drafts, setDrafts] = useState<Readonly<Record<string, QuestionDraft>>>({});
  const now = useClock(end === null);

  const send = useCallback(
    (answer: Parameters<typeof answerFromAfar>[2]) => {
      setAnswering(true);
      void answerFromAfar(sessionId, request.requestId, answer)
        .then(setEnd)
        .finally(() => {
          setAnswering(false);
        });
    },
    [sessionId, request.requestId],
  );

  return {
    request: { ...request, isAnswering: answering || (end !== null && end.kind !== 'refused') },
    remainingMs: Math.max(0, new Date(request.expiresAt).getTime() - now),
    end,
    answer: (_request, decision, scope, reason, reach) => {
      send({
        decision,
        scope,
        reason: decision === 'deny' ? reasonOf(reason, REFUSED_FROM_BOX) : null,
        reach: reach ?? null,
        answers: null,
      });
    },
    extend: () => {
      void extendFromAfar(sessionId, request.requestId);
    },
    drafts,
    saveDraft: (requestId, draft) => {
      setDrafts((current) => ({ ...current, [requestId]: draft }));
    },
    answerQuestion: (_request, answers) => {
      send({ decision: 'allow', scope: 'once', reason: null, reach: null, answers });
    },
    declineQuestion: (_request, reason) => {
      send({
        decision: 'deny',
        scope: 'once',
        reason: reasonOf(reason, DECLINED_FROM_BOX),
        reach: null,
        answers: null,
      });
    },
  };
}

/** The reason a refusal carries: what the person wrote, or ours when they wrote nothing. */
function reasonOf(written: string | undefined, ours: string): string {
  const said = written?.trim() ?? '';
  return said === '' ? ours : said;
}
