import { useId } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterSelect } from '@/shared/components/FilterSelect';
import { FolderSelect } from '@/shared/components/FolderSelect';
import { useBudgetFolders } from '../hooks/useBudgets';
import type { BudgetForm, BudgetProblems } from '../lib/budget-form';
import type { BudgetUnit } from '../types/budget';

/** What every group of fields is given: the form, and how a field changes it. */
interface FieldsProps {
  readonly form: BudgetForm;
  onChange(next: Partial<BudgetForm>, field?: keyof BudgetProblems): void;
}

const FIELD = 'h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8';

/** The choices of each field — keys named in full for the i18n check. */
const SCOPES = [
  ['user', 'usage.budget.scopeUser'],
  ['folder', 'usage.budget.scopeFolder'],
] as const;

const PERIODS = [
  ['day', 'usage.budget.periodDay'],
  ['month', 'usage.budget.periodMonth'],
] as const;

const UNITS: Readonly<Record<BudgetUnit, string>> = {
  usd: 'usage.budget.unitUsd',
  tokens: 'usage.budget.unitTokens',
};

const MODES = [
  ['notify', 'usage.budgetForm.modeNotify', 'usage.budgetForm.modeNotifyHint'],
  ['block', 'usage.budgetForm.modeBlock', 'usage.budgetForm.modeBlockHint'],
] as const;

/** A problem of a field, said beside it and tied to it — or nothing. */
function Problem({
  id,
  messageKey,
}: {
  readonly id: string;
  readonly messageKey?: string | undefined;
}): ReactNode {
  const { t } = useTranslation();

  return messageKey === undefined ? null : (
    <span id={id} className="text-ui-sm text-destructive">
      {t(messageKey)}
    </span>
  );
}

/**
 * Whose budget it is and by what period — fixed once it exists: another scope or period is another
 * budget. The folder is picked from the open tabs, the recent folders and the ones that spent this
 * month, never typed (D-15).
 */
export function BudgetScopeFields({
  form,
  editing,
  zone,
  problems,
  onChange,
}: FieldsProps & {
  readonly editing: boolean;
  readonly zone: string;
  readonly problems: BudgetProblems;
}): React.JSX.Element {
  const { t } = useTranslation();
  const folders = useBudgetFolders(form.folder, zone);
  const problemId = useId();

  return (
    <fieldset disabled={editing} className="flex flex-col gap-3">
      <legend className="sr-only">{t('usage.budgetForm.scopeLegend')}</legend>
      <div className="flex flex-wrap gap-3">
        <FilterSelect
          label={t('usage.budgetForm.scope')}
          value={form.scope}
          options={SCOPES.map(([value, key]) => ({ value, label: t(key) }))}
          onChange={(scope) => {
            onChange({ scope: scope as BudgetForm['scope'] });
          }}
        />
        <FilterSelect
          label={t('usage.budgetForm.period')}
          value={form.period}
          options={PERIODS.map(([value, key]) => ({ value, label: t(key) }))}
          onChange={(period) => {
            onChange({ period: period as BudgetForm['period'] });
          }}
        />
      </div>
      {form.scope === 'folder' && (
        <div className="flex flex-col gap-1">
          <FolderSelect
            label={t('usage.budgetForm.folder')}
            noneLabel={t('usage.budgetForm.folderNone')}
            value={form.folder}
            choices={folders}
            onChange={(folder) => {
              onChange({ folder }, 'folder');
            }}
          />
          <span className="text-ui-xs text-muted-foreground">
            {t('usage.budgetForm.folderHint')}
          </span>
          <Problem id={problemId} messageKey={problems.folder} />
        </div>
      )}
    </fieldset>
  );
}

/**
 * The limit, in the budget's unit — dollars when an engine that is on reports a cost, tokens when none
 * does: only the unit the engines report is offered (B-23) — and the thresholds.
 */
export function BudgetLimitFields({
  form,
  problems,
  onChange,
}: FieldsProps & {
  readonly problems: BudgetProblems;
}): React.JSX.Element {
  const { t } = useTranslation();
  const limitProblem = useId();
  const thresholdsProblem = useId();

  return (
    <div className="flex flex-col gap-3">
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('usage.budgetForm.limit', { unit: t(UNITS[form.unit]) })}
        <input
          className={FIELD}
          inputMode={form.unit === 'usd' ? 'decimal' : 'numeric'}
          value={form.limit}
          aria-invalid={problems.limit !== undefined}
          aria-describedby={problems.limit === undefined ? undefined : limitProblem}
          onChange={(event) => {
            onChange({ limit: event.target.value }, 'limit');
          }}
        />
      </label>
      <Problem id={limitProblem} messageKey={problems.limit} />
      <label className="flex flex-col gap-1 text-ui-sm">
        {t('usage.budgetForm.thresholds')}
        <input
          className={FIELD}
          value={form.thresholds}
          aria-invalid={problems.thresholds !== undefined}
          aria-describedby={
            problems.thresholds === undefined
              ? `${thresholdsProblem}-hint`
              : `${thresholdsProblem}-hint ${thresholdsProblem}`
          }
          onChange={(event) => {
            onChange({ thresholds: event.target.value }, 'thresholds');
          }}
        />
      </label>
      <span id={`${thresholdsProblem}-hint`} className="text-ui-xs text-muted-foreground">
        {t('usage.budgetForm.thresholdsHint')}
      </span>
      <Problem id={thresholdsProblem} messageKey={problems.thresholds} />
    </div>
  );
}

/** A choice with a line under it saying what it does — the line is the control's description. */
function Choice({
  type,
  label,
  hint,
  checked,
  onChange,
}: {
  readonly type: 'radio' | 'checkbox';
  readonly label: string;
  readonly hint: string;
  readonly checked: boolean;
  onChange(checked: boolean): void;
}): React.JSX.Element {
  const id = useId();

  return (
    <div className="flex items-start gap-2 text-ui-sm">
      <input
        id={id}
        type={type}
        name={type === 'radio' ? 'budget-mode' : undefined}
        className="mt-1"
        checked={checked}
        aria-describedby={`${id}-hint`}
        onChange={(event) => {
          onChange(event.target.checked);
        }}
      />
      <div className="flex flex-col">
        <label htmlFor={id}>{label}</label>
        <span id={`${id}-hint`} className="text-ui-xs text-muted-foreground">
          {hint}
        </span>
      </div>
    </div>
  );
}

/** What happens at the limit — warn, or refuse new prompts too — and whether the phone is told. */
export function BudgetRuleFields({ form, onChange }: FieldsProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="text-ui-sm">{t('usage.budgetForm.mode')}</legend>
        {MODES.map(([mode, label, hint]) => (
          <Choice
            key={mode}
            type="radio"
            label={t(label)}
            hint={t(hint)}
            checked={form.mode === mode}
            onChange={() => {
              onChange({ mode });
            }}
          />
        ))}
      </fieldset>
      <Choice
        type="checkbox"
        label={t('usage.budgetForm.push')}
        hint={t('usage.budgetForm.pushHint')}
        checked={form.push}
        onChange={(push) => {
          onChange({ push });
        }}
      />
    </div>
  );
}
