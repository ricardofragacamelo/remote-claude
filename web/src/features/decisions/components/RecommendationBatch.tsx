import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { ConfirmFooterButtons } from '@/shared/components/ConfirmFooterButtons';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useRecommendationBatch } from '../hooks/useRecommendationBatch';
import { titleOf } from '../lib/decision-text';
import type { Decision } from '../types/decision';

export interface RecommendationBatchProps {
  readonly open: readonly Decision[];
}

/**
 * "Accept every recommendation" (B-15, D-14): offered with two or more open decisions totally
 * recommended; lists what will be answered and asks before anything goes (S-79); says how each ended.
 * The requests of the sessions never enter.
 */
export function RecommendationBatch({ open }: RecommendationBatchProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const batch = useRecommendationBatch(open);
  const [asking, setAsking] = useState(false);

  if (batch.candidates.length < 2 && batch.results === null) {
    return null;
  }

  return (
    <section className="flex flex-col gap-2" aria-label={t('decisions.batch.title')}>
      {batch.candidates.length < 2 ? null : (
        <div>
          <Button
            type="button"
            variant="outline"
            disabled={batch.running}
            onClick={() => {
              setAsking(true);
            }}
          >
            {t('decisions.batch.action', { count: batch.candidates.length })}
          </Button>
        </div>
      )}
      <DialogFrame
        open={asking}
        onClose={() => {
          setAsking(false);
        }}
        title={t('decisions.batch.confirmTitle', { count: batch.candidates.length })}
        description={t('decisions.batch.confirmBody')}
        footer={
          <ConfirmFooterButtons
            keys={{
              cancel: 'decisions.batch.cancel',
              confirm: 'decisions.batch.confirm',
              busy: 'decisions.batch.running',
            }}
            busy={batch.running}
            onCancel={() => {
              setAsking(false);
            }}
            onConfirm={() => {
              setAsking(false);
              batch.run();
            }}
          />
        }
      >
        <ul className="flex list-disc flex-col gap-1 pl-5 text-ui-sm">
          {batch.candidates.map((decision) => (
            <li key={decision.id}>{titleOf(t, decision)}</li>
          ))}
        </ul>
      </DialogFrame>
      {batch.error === null ? null : (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(batch.error.messageKey, batch.error.params)}
        </p>
      )}
      {batch.results === null ? null : (
        <ul className="flex flex-col gap-1 text-ui-sm" aria-label={t('decisions.batch.results')}>
          {batch.results.map((result) => (
            <li key={result.id}>
              {t(`decisions.batchOutcome.${result.outcome}`, {
                title: result.decision === null ? result.id : titleOf(t, result.decision),
              })}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
