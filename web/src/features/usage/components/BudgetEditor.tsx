import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { useBudgetEdits } from '../hooks/useBudgetEdits';
import { useBudgetPreview } from '../hooks/useBudgetPreview';
import { useBudgetUnit, useBudgetZone } from '../hooks/useBudgets';
import { checkForm, formOf, serverProblems } from '../lib/budget-form';
import type { BudgetForm, BudgetProblems } from '../lib/budget-form';
import { budgetName } from '../lib/budget-view';
import { useBudgetEditor } from '../store/budget-editor.store';
import type { UsageBudget } from '../types/budget';
import { BudgetLimitFields, BudgetRuleFields, BudgetScopeFields } from './BudgetFields';

/**
 * The panel to create or edit a budget (plan 16, B-28), open from the tab, a row and the palette:
 * every field checked as it is typed, the folder picked from a list — never typed (D-15) —, and,
 * before saving, what the budget would already be at with what was spent so far (S-114).
 */
export function BudgetEditor(): React.JSX.Element {
  const { t } = useTranslation();
  const { editing, close } = useBudgetEditor();
  const budget = editing?.kind === 'edit' ? editing.budget : null;

  // Leaving the screen closes the panel: it does not open again on its own next time.
  useEffect(() => close, [close]);

  return (
    <DialogFrame
      open={editing !== null}
      onClose={close}
      title={
        budget === null
          ? t('usage.budgetForm.titleNew')
          : t('usage.budgetForm.titleEdit', { name: budgetName(budget, t) })
      }
      description={t('usage.budgetForm.description')}
      footer={null}
    >
      {editing !== null && (
        <BudgetFormBody key={budget?.id ?? 'new'} budget={budget} onClose={close} />
      )}
    </DialogFrame>
  );
}

/** The problems on screen: the ones of the fields touched — all of them once saving was tried. */
function shownProblems(
  problems: BudgetProblems,
  touched: ReadonlySet<keyof BudgetProblems>,
  tried: boolean,
): BudgetProblems {
  return Object.fromEntries(
    Object.entries(problems).filter(
      ([field]) => tried || touched.has(field as keyof BudgetProblems),
    ),
  );
}

function BudgetFormBody({
  budget,
  onClose,
}: {
  readonly budget: UsageBudget | null;
  onClose(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const unit = useBudgetUnit();
  const zone = useBudgetZone();
  const edits = useBudgetEdits();
  const [form, setForm] = useState<BudgetForm>(() => formOf(budget, unit));
  const [touched, setTouched] = useState<ReadonlySet<keyof BudgetProblems>>(new Set());
  const [tried, setTried] = useState(false);
  const { draft, problems } = checkForm(form);
  const preview = useBudgetPreview(form, zone);
  const shown = {
    ...shownProblems(problems, touched, tried),
    ...serverProblems(edits.saveError?.details ?? []),
  };
  const change = (next: Partial<BudgetForm>, field?: keyof BudgetProblems): void => {
    setForm({ ...form, ...next });
    if (field !== undefined) setTouched(new Set([...touched, field]));
  };

  return (
    <form
      className="flex flex-col gap-3"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        setTried(true);
        if (draft !== null) edits.save(budget, draft, onClose);
      }}
    >
      <BudgetScopeFields
        form={form}
        editing={budget !== null}
        zone={zone}
        problems={shown}
        onChange={change}
      />
      <BudgetLimitFields form={form} problems={shown} onChange={change} />
      <BudgetRuleFields form={form} onChange={change} />
      {preview !== null && (
        <p role="status" className="rounded-md bg-muted p-2 text-ui-sm">
          {t(
            form.period === 'day' ? 'usage.budgetForm.previewDay' : 'usage.budgetForm.previewMonth',
            {
              percent: preview,
            },
          )}
        </p>
      )}
      {edits.saveError !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(edits.saveError.messageKey, edits.saveError.params)}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" onClick={onClose}>
          {t('usage.budgetForm.cancel')}
        </Button>
        <Button type="submit" disabled={edits.isSaving}>
          {t('usage.budgetForm.save')}
        </Button>
      </div>
    </form>
  );
}
