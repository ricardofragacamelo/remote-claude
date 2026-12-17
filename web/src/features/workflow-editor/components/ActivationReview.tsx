import { useEffect } from 'react';
import { Sparkles } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useEngines } from '@/features/session';
import { WorkflowFolder } from '@/features/workflow';
import type { ReviewedVersion } from '@/features/workflow';
import { Markdown } from '@/shared/components/markdown/Markdown';
import { Button } from '@/shared/components/ui/button';
import { useBuilderConversation } from '../hooks/useBuilderConversation';
import type { BuilderControl } from '../hooks/useBuilderConversation';
import { useBuilderSetup } from '../hooks/useBuilderSetup';
import type { BuilderSetup } from '../hooks/useBuilderSetup';
import { useVersionReview } from '../hooks/useVersionReview';
import type { VersionReview } from '../hooks/useVersionReview';
import { reviewKey, useReviewsStore } from '../store/reviews.store';
import { FindingsList } from './FindingsList';

export interface ActivationReviewProps {
  readonly about: ReviewedVersion;
  readonly builder: BuilderControl;
  readonly setup: BuilderSetup;
  /** Goes to a step in the editor — the review closes. */
  onSee(step: string): void;
}

/** What the review says now: what it is, that it goes, what it found, or why it did not come. */
function ReviewState({
  review,
  onSee,
}: {
  readonly review: VersionReview;
  onSee(step: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const agent = useEngines().nameOf(null);
  return (
    <>
      {review.state === 'idle' && (
        <p className="text-ui-sm text-muted-foreground">{t('workflowEditor.review.hint')}</p>
      )}
      {review.state === 'reviewing' && (
        <p role="status" className="text-ui-sm text-muted-foreground motion-safe:animate-pulse">
          {t('workflowEditor.review.working', { agent })}
        </p>
      )}
      {review.done !== null && (
        <>
          {review.done.reply !== null && (
            <Markdown source={review.done.reply} className="text-ui-sm" />
          )}
          <FindingsList findings={review.done.findings} onSee={onSee} />
        </>
      )}
      {review.failure !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(review.failure.messageKey, { ...review.failure.params, agent })}
        </p>
      )}
    </>
  );
}

/** How a review is asked: the folder, when a conversation has to be opened for it, and the button. */
function ReviewAsk({
  review,
  setup,
  asksFolder,
}: {
  readonly review: VersionReview;
  readonly setup: BuilderSetup;
  /** No conversation goes on: a new one needs a folder to read. */
  readonly asksFolder: boolean;
}): React.JSX.Element {
  const { t } = useTranslation();
  const ready = !asksFolder || setup.folder !== undefined;
  return (
    <>
      {asksFolder && (
        <WorkflowFolder
          label={t('workflowEditor.builder.folder')}
          noneLabel={t('workflowEditor.builder.noFolder')}
          value={setup.folder}
          onChange={setup.setFolder}
        />
      )}
      <Button
        variant="outline"
        size="sm"
        className="self-start"
        disabled={!ready || review.busy}
        title={review.busy ? t('workflow.error.builderBusy') : undefined}
        onClick={() => {
          review.ask(setup.folder, setup.agent);
        }}
      >
        {t(review.done === null ? 'workflowEditor.review.ask' : 'workflowEditor.review.again')}
      </Button>
    </>
  );
}

/**
 * "Ask the assistant for a review" in the review of an activation (plan 41, B-13; D-10): optional, and
 * never in the way of turning the version on. What it found is grouped by how serious it is, and kept
 * for this version; "Review again" asks once more (S-76).
 */
export function ActivationReview({
  about,
  builder,
  setup,
  onSee,
}: ActivationReviewProps): React.JSX.Element {
  const { t } = useTranslation();
  const review = useVersionReview(about, builder);
  const { conversation } = builder;
  return (
    <section
      aria-label={t('workflowEditor.review.title')}
      className="flex flex-col gap-2 rounded-md border p-3"
    >
      <h3 className="flex items-center gap-1.5 text-ui font-ui-strong">
        <Sparkles aria-hidden className="size-4 text-flow-agent" />
        {t('workflowEditor.review.title')}
      </h3>
      <ReviewState review={review} onSee={onSee} />
      {review.state !== 'reviewing' && (
        <ReviewAsk
          review={review}
          setup={setup}
          asksFolder={conversation === null || conversation.state === 'ended'}
        />
      )}
    </section>
  );
}

/**
 * The same review where there is no editor — the list of workflows (plan 41, D-16): a conversation of
 * its own, which ends when the review of the activation closes; what it found stays with the version.
 */
export function ListActivationReview({
  about,
  onSee,
}: Pick<ActivationReviewProps, 'about' | 'onSee'>): React.JSX.Element {
  const builder = useBuilderConversation(about.workflowId);
  const setup = useBuilderSetup(about.workflowId);
  const key = reviewKey(about.workflowId, about.version);
  // Closed before the answer: the conversation ends with it, and nothing is waited for any more.
  useEffect(
    () => () => {
      const { byVersion, forget } = useReviewsStore.getState();
      if (byVersion.get(key)?.kind === 'asked') {
        forget(key);
      }
    },
    [key],
  );
  return <ActivationReview about={about} builder={builder} setup={setup} onSee={onSee} />;
}
