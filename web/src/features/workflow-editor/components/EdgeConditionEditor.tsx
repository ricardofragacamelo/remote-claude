import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { Button } from '@/shared/components/ui/button';
import { OPERATORS, draftOf, whenOf } from '../lib/condition-rows';
import { CONTROL, controlBorder } from './fields/controls';
import type { ConditionDraft, ConditionRow, Operator } from '../lib/condition-rows';

export interface EdgeConditionEditorProps {
  /** The branch it edits: where it goes, and its condition as the text writes it. */
  readonly to: string;
  readonly when: Readonly<Record<string, unknown>>;
  onSave(when: Readonly<Record<string, unknown>>): void;
}

/** The words of each operator — named in full for the check of the catalogues. */
const OPERATOR_KEYS: Readonly<Record<Operator, string>> = {
  equals: 'workflowEditor.condition.equals',
  notEquals: 'workflowEditor.condition.notEquals',
  in: 'workflowEditor.condition.in',
  contains: 'workflowEditor.condition.contains',
  startsWith: 'workflowEditor.condition.startsWith',
  matches: 'workflowEditor.condition.matches',
  lessThan: 'workflowEditor.condition.lessThan',
  greaterThan: 'workflowEditor.condition.greaterThan',
  exists: 'workflowEditor.condition.exists',
  isEmpty: 'workflowEditor.condition.isEmpty',
};

function Row({
  row,
  index,
  onChange,
}: {
  readonly row: ConditionRow;
  readonly index: number;
  onChange(row: ConditionRow): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  return (
    <div className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_9rem_minmax(0,1fr)]" data-row={index}>
      <label htmlFor={`${id}-path`} className="sr-only">
        {t('workflowEditor.condition.path')}
      </label>
      <input
        id={`${id}-path`}
        value={row.path}
        placeholder={t('workflowEditor.condition.path')}
        onChange={(event) => {
          onChange({ ...row, path: event.target.value });
        }}
        className={cn(CONTROL, controlBorder(false), 'font-mono')}
      />
      <label htmlFor={`${id}-operator`} className="sr-only">
        {t('workflowEditor.condition.operator')}
      </label>
      <select
        id={`${id}-operator`}
        value={row.operator}
        onChange={(event) => {
          onChange({ ...row, operator: event.target.value as Operator });
        }}
        className={cn(CONTROL, controlBorder(false))}
      >
        {OPERATORS.map((operator) => (
          <option key={operator} value={operator}>
            {t(OPERATOR_KEYS[operator])}
          </option>
        ))}
      </select>
      <label htmlFor={`${id}-value`} className="sr-only">
        {t('workflowEditor.condition.value')}
      </label>
      <input
        id={`${id}-value`}
        value={row.value}
        placeholder={t('workflowEditor.condition.value')}
        onChange={(event) => {
          onChange({ ...row, value: event.target.value });
        }}
        className={cn(CONTROL, controlBorder(false), 'font-mono')}
      />
    </div>
  );
}

/**
 * The condition of a branch, built rather than typed (plan 36, B-16; S-78): comparisons of a path,
 * an operator of the proposal (§6.7) and a value, joined by `all` or `any`, negated by `not`. Saving
 * rewrites the `when` of the branch in the text — and only it.
 */
export function EdgeConditionEditor({
  to,
  when,
  onSave,
}: EdgeConditionEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const [draft, setDraft] = useState<ConditionDraft>(() => draftOf(when));
  const set = (change: Partial<ConditionDraft>): void => {
    setDraft((current) => ({ ...current, ...change }));
  };
  return (
    <fieldset className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
      <legend className="px-1 text-ui-sm font-ui-strong">
        {t('workflowEditor.condition.title', { to })}
      </legend>
      <p className="text-ui-xs text-muted-foreground">{t('workflowEditor.condition.help')}</p>
      {draft.rows.map((row, index) => (
        <Row
          key={index}
          row={row}
          index={index}
          onChange={(next) => {
            set({ rows: draft.rows.map((each, at) => (at === index ? next : each)) });
          }}
        />
      ))}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-ui-sm">
        <Button
          variant="outline"
          size="sm"
          onClick={() => {
            set({ rows: [...draft.rows, { path: '', operator: 'equals', value: '' }] });
          }}
        >
          {t('workflowEditor.condition.add')}
        </Button>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            checked={draft.join === 'all'}
            onChange={() => {
              set({ join: 'all' });
            }}
          />
          {t('workflowEditor.condition.all')}
        </label>
        <label className="flex items-center gap-1">
          <input
            type="radio"
            checked={draft.join === 'any'}
            onChange={() => {
              set({ join: 'any' });
            }}
          />
          {t('workflowEditor.condition.any')}
        </label>
        <label className="flex items-center gap-1">
          <input
            type="checkbox"
            checked={draft.negated}
            onChange={(event) => {
              set({ negated: event.target.checked });
            }}
          />
          {t('workflowEditor.condition.not')}
        </label>
        <Button
          size="sm"
          className="ml-auto"
          onClick={() => {
            onSave(whenOf(draft));
          }}
        >
          {t('workflowEditor.condition.save')}
        </Button>
      </div>
    </fieldset>
  );
}
