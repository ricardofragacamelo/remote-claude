import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/components/EmptyState';
import { useDecision } from '../hooks/useDecision';
import { ErrorState } from '@/shared/components/ErrorState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { DecisionCard } from './DecisionCard';
import type { SessionOpener } from './DecisionEvidenceList';

export interface DecisionLinkProps {
  readonly decisionId: string;
  readonly onOpenSession: SessionOpener;
}

/**
 * `/decisions/:id` (B-15): the decision a link names, focused and marked seen when open; answered or
 * withdrawn, the card says how it ended; one that is not there is the not-found state (S-80).
 */
export function DecisionLink({ decisionId, onOpenSession }: DecisionLinkProps): React.JSX.Element {
  const { t } = useTranslation();
  const { decision, isLoading, error, reload } = useDecision(decisionId);

  if (isLoading) {
    return (
      <LoadStatus
        isLoading
        error={null}
        loadingLabel={t('decisions.screen.loading')}
        onRetry={reload}
      />
    );
  }
  if (error?.code === 'DECISION_NOT_FOUND' || decision === undefined) {
    return error === null || error.code === 'DECISION_NOT_FOUND' ? (
      <EmptyState title={t('decisions.missing.title')} description={t('decisions.missing.body')} />
    ) : (
      <ErrorState error={error} onRetry={reload} />
    );
  }

  return <DecisionCard decision={decision} onOpenSession={onOpenSession} />;
}
