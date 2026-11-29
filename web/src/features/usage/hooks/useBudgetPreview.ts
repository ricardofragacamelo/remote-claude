import { useMemo } from 'react';

import { limitOf, previewPercent, spentOf } from '../lib/budget-form';
import type { BudgetForm } from '../lib/budget-form';
import { todayIn } from '../lib/usage-period';
import type { BudgetScope } from '../types/budget';
import type { UsageQuery } from '../types/usage';
import { useUsageSummary } from './useUsageReads';

/** Today's read of the scope — `null` while the zone is unknown or no folder is chosen yet. */
function previewQuery(
  timeZone: string | null,
  scope: BudgetScope,
  folder: string | undefined,
): UsageQuery | null {
  if (timeZone === null || (scope === 'folder' && folder === undefined)) {
    return null;
  }

  const today = todayIn(timeZone);
  return { from: today, to: today, timeZone, models: [], folder };
}

/**
 * The preview of the panel (plan 16, B-28, S-114): what the budget being typed would already be at
 * with what was spent so far in its period — today for a daily one, this month for a monthly one —
 * in its scope: everything, or the folder chosen. `null` while the limit is wrong, no folder is
 * chosen yet, or the spend is not read yet.
 */
export function useBudgetPreview(form: BudgetForm, timeZone: string | null): number | null {
  const folder = form.scope === 'folder' ? form.folder : undefined;
  const query = useMemo(
    () => previewQuery(timeZone, form.scope, folder),
    [timeZone, form.scope, folder],
  );
  const summary = useUsageSummary(query);
  const cards = query === null ? undefined : summary.data?.cards;
  const card = form.period === 'day' ? cards?.today : cards?.month;

  return previewPercent(
    card === undefined ? null : spentOf(card.totals, form.unit),
    limitOf(form.limit, form.unit),
  );
}
