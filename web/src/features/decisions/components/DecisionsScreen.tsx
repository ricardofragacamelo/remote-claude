import { useTranslation } from 'react-i18next';

import { LoadStatus } from '@/shared/components/LoadStatus';
import { ErrorState } from '@/shared/components/ErrorState';
import { EmptyState } from '@/shared/components/EmptyState';
import { useDecisionInbox } from '../hooks/useDecisionInbox';
import { grouped } from '../lib/decision-groups';
import { DecisionCard } from './DecisionCard';
import type { SessionOpener } from './DecisionEvidenceList';
import { RecommendationBatch } from './RecommendationBatch';
import type { Decision } from '../types/decision';

export interface DecisionsScreenProps {
  readonly onOpenSession: SessionOpener;
}

/**
 * The decision box (B-13): everything that waits for the person, from every session, in the order of
 * the server, grouped by what it holds — and, folded, what was answered recently, with who and from
 * where. An empty box says what would appear here and where it would come from.
 */
export function DecisionsScreen({ onOpenSession }: DecisionsScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const inbox = useDecisionInbox();

  if (inbox.error !== null) {
    return <ErrorState error={inbox.error} onRetry={inbox.reload} />;
  }
  if (inbox.isLoading) {
    return (
      <LoadStatus
        isLoading
        error={null}
        loadingLabel={t('decisions.screen.loading')}
        onRetry={inbox.reload}
        rows={3}
      />
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Waiting items={inbox.box?.items ?? []} onOpenSession={onOpenSession} />
      <Recent items={inbox.recent?.items ?? []} onOpenSession={onOpenSession} />
    </div>
  );
}

interface ListProps {
  readonly items: readonly Decision[];
  readonly onOpenSession: SessionOpener;
}

/** What waits, in its groups — or the empty state that says what would appear. */
function Waiting({ items, onOpenSession }: ListProps): React.JSX.Element {
  const { t } = useTranslation();

  // The batch stays when it emptied the box: what it says of each decision is still to be read.
  return (
    <>
      <RecommendationBatch open={items} />
      {items.length === 0 ? (
        <EmptyState title={t('decisions.empty.title')} description={t('decisions.empty.body')} />
      ) : null}
      {grouped(items).map(({ group, items: inGroup }) => (
        <section key={group} className="flex flex-col gap-2" aria-labelledby={`group-${group}`}>
          <h2 id={`group-${group}`} className="text-ui-sm font-medium text-muted-foreground">
            {t(`decisions.group.${group}`, { count: inGroup.length })}
          </h2>
          {inGroup.map((decision) => (
            <DecisionCard key={decision.id} decision={decision} onOpenSession={onOpenSession} />
          ))}
        </section>
      ))}
    </>
  );
}

/** The ones answered recently, folded, with who and from where. */
function Recent({ items, onOpenSession }: ListProps): React.JSX.Element | null {
  const { t } = useTranslation();

  return items.length === 0 ? null : (
    <details className="flex flex-col gap-2">
      <summary className="cursor-pointer text-ui-sm text-muted-foreground">
        {t('decisions.recent.title', { count: items.length })}
      </summary>
      {items.map((decision) => (
        <DecisionCard key={decision.id} decision={decision} onOpenSession={onOpenSession} />
      ))}
    </details>
  );
}
