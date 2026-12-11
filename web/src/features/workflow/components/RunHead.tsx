import { useTranslation } from 'react-i18next';

import { keyOf, RUN_STATUS_KEYS } from '../lib/labels';
import { spentText } from '../lib/run-text';
import { progressOf } from '../lib/batches';
import type { RunAndBatches } from '../lib/batches';
import { durationText } from '../lib/run-state';

/**
 * The head of the run, as it is now (S-199; plan 34, S-181): its state, the batches done of all, how
 * long, the cost against the budget — only when the engine reports one —, and the decisions waiting.
 */
export function RunHead({ run, batches }: RunAndBatches): React.JSX.Element {
  const { t } = useTranslation();
  const waiting = run.decisions.filter((decision) => decision.status === 'open').length;
  const progress = progressOf(batches);
  return (
    <div className="flex flex-col gap-2">
      {progress.total > 0 && (
        <div className="flex items-center gap-2 text-ui-sm">
          <progress
            className="h-2 flex-1"
            max={progress.total}
            value={progress.settled}
            aria-label={t('workflow.batches.progress', {
              done: progress.done,
              total: progress.total,
            })}
          />
          <span>
            {t('workflow.batches.progress', { done: progress.done, total: progress.total })}
          </span>
        </div>
      )}
      <dl className="grid grid-cols-2 gap-x-4 text-ui-sm md:grid-cols-4">
        <dt>{t('workflow.panel.status')}</dt>
        <dd data-status={run.status}>
          {t(keyOf(RUN_STATUS_KEYS, run.status, 'workflow.runStatus.unknown'))}
        </dd>
        <dt>{t('workflow.panel.duration')}</dt>
        <dd>{durationText(run.durationMs)}</dd>
        <dt>{t('workflow.panel.spent')}</dt>
        <dd>{spentText(t, run.cost)}</dd>
        <dt>{t('workflow.panel.waiting')}</dt>
        <dd>{t('workflow.panel.waitingCount', { count: waiting })}</dd>
      </dl>
    </div>
  );
}
