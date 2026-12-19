import { CircleDollarSign } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import type { EstimateState } from '../hooks/useStepStats';

/** A money amount as the screen says it, in the unit of the runs. */
function amountOf(value: number, unit: string, language: string): string {
  return unit === 'usd'
    ? new Intl.NumberFormat(language, {
        style: 'currency',
        currency: 'USD',
        maximumFractionDigits: 4,
      }).format(value)
    : `${value.toFixed(4)} ${unit}`;
}

/**
 * The estimate of the cost of a run (plan 42, B-17, D-07; R-05): a range — never a promise —, by how
 * many of the last runs, the steps of the way with no history for the agent they would use said
 * apart (S-104, S-136); with no run in the history, why there is none (S-105).
 */
export function CostEstimate({
  state,
}: {
  readonly state: EstimateState;
}): React.JSX.Element | null {
  const { t, i18n } = useTranslation();
  if (state.kind === 'reading') {
    return null;
  }
  if (state.kind === 'none') {
    return (
      <p role="note" className="flex items-center gap-1.5 text-ui-xs text-muted-foreground">
        <CircleDollarSign aria-hidden className="size-4" />
        {t('workflowEditor.estimate.none')}
      </p>
    );
  }
  const { estimate } = state;
  return (
    <div role="note" className="flex flex-col gap-0.5 rounded-md border bg-muted/40 p-2 text-ui-xs">
      <p className="flex items-center gap-1.5 font-ui-strong">
        <CircleDollarSign aria-hidden className="size-4 text-muted-foreground" />
        {t('workflowEditor.estimate.range', {
          min: amountOf(estimate.min, estimate.unit, i18n.language),
          max: amountOf(estimate.max, estimate.unit, i18n.language),
          runs: estimate.runs,
        })}
      </p>
      {estimate.missing > 0 && (
        <p className="text-muted-foreground">
          {t('workflowEditor.estimate.missing', { count: estimate.missing })}
        </p>
      )}
    </div>
  );
}
