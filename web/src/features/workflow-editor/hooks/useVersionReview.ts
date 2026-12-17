import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowBuilderConversation } from '@remote-claude/contracts';

import type { ReviewedVersion } from '@/features/workflow';
import { reviewKey, useReviewsStore } from '../store/reviews.store';
import type { KeptReview } from '../store/reviews.store';
import { isAnswering } from './useBuilderConversation';
import type { BuilderControl } from './useBuilderConversation';
import type { WorkflowAgent } from '../lib/workflow-agent';

/** The failure of a review, as a key and its params. */
interface ReviewFailure {
  readonly messageKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** The review of one version by the assistant (plan 41, B-13). */
export interface VersionReview {
  readonly state: 'idle' | 'reviewing' | 'done';
  readonly done: Extract<KeptReview, { kind: 'done' }> | null;
  readonly failure: ReviewFailure | null;
  /** The conversation is answering something else: nothing is asked now. */
  readonly busy: boolean;
  /** Asks — in the conversation there is, or in one opened on [folder]. */
  ask(folder: string | undefined, agent: WorkflowAgent): void;
}

type Conversation = WorkflowBuilderConversation | null;
type Asked = Extract<KeptReview, { kind: 'asked' }>;

/** Why the last turn of [conversation] gives no review: it failed since it was [asked], or it ended. */
function turnFailure(conversation: Conversation, asked: Asked | null): ReviewFailure | null {
  const last = conversation?.turns.at(-1);
  if (last !== undefined && last.failure !== null && last.id !== asked?.turn) {
    return last.failure;
  }
  return conversation?.state === 'ended'
    ? { messageKey: 'workflow.error.builderEnded', params: {} }
    : null;
}

/** Why the review did not come: opening or sending was refused, or the conversation gave none. */
function failureOf(builder: BuilderControl, asked: Asked | null): ReviewFailure | null {
  const { conversation, error } = builder;
  if (error !== null && error !== asked?.error) {
    return error;
  }
  return builder.gone
    ? { messageKey: 'workflow.error.builderNotFound', params: {} }
    : turnFailure(conversation, asked);
}

/** The review [conversation] answered since it was [asked], when its last turn is one. */
function answeredReview(
  conversation: Conversation,
  asked: Asked | null,
): Extract<KeptReview, { kind: 'done' }> | null {
  const turn = conversation?.turns.at(-1);
  return turn?.intent === 'review' && turn.status === 'answered' && turn.id !== asked?.turn
    ? { kind: 'done', reply: turn.reply, findings: turn.findings ?? [] }
    : null;
}

/** Whether [builder] has something on its way: opening, sending or answering. */
function underWay(builder: BuilderControl): boolean {
  return builder.opening || builder.sending || isAnswering(builder.conversation);
}

/**
 * The review of a version by the assistant (plan 41, B-13; D-10): asked in the conversation there is —
 * or in one opened for it —, followed by its watch, and kept by version, so it is asked once.
 */
export function useVersionReview(about: ReviewedVersion, builder: BuilderControl): VersionReview {
  const { t } = useTranslation();
  const key = reviewKey(about.workflowId, about.version);
  const kept = useReviewsStore((state) => state.byVersion.get(key)) ?? null;
  const { keep, forget } = useReviewsStore.getState();
  const asked = kept?.kind === 'asked' ? kept : null;
  const going = underWay(builder);
  const failure = going ? null : failureOf(builder, asked);

  useEffect(() => {
    if (asked === null || going) {
      return;
    }
    const answer = answeredReview(builder.conversation, asked);
    if (failure !== null) {
      forget(key);
    } else if (answer !== null) {
      keep(key, answer);
    }
  }, [asked, going, builder.conversation, failure, key, keep, forget]);

  return {
    ...shownOf(kept, going, failure),
    ask: (folder, agent) => {
      const ask = { prompt: t('workflowEditor.ask.reviewPrompt'), intent: 'review' as const };
      const { conversation } = builder;
      if (conversation !== null && conversation.state !== 'ended') {
        builder.send(ask, about.text);
      } else if (folder !== undefined) {
        builder.end();
        builder.start(folder, agent, { purpose: 'review', first: { ask, yaml: about.text } });
      } else {
        return;
      }
      keep(key, {
        kind: 'asked',
        turn: conversation?.turns.at(-1)?.id ?? null,
        error: builder.error,
      });
    },
  };
}

/** What the screen shows of the review kept: asked, done, or why it did not come. */
function shownOf(
  kept: KeptReview | null,
  going: boolean,
  failure: ReviewFailure | null,
): Omit<VersionReview, 'ask'> {
  if (kept?.kind === 'asked') {
    return { state: 'reviewing', done: null, failure: null, busy: false };
  }
  return { state: kept === null ? 'idle' : 'done', done: kept, failure, busy: going };
}
