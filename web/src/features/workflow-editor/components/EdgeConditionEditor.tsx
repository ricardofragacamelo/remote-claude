import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { OPERATORS, draftOf, whenOf } from '../lib/condition-rows';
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
    <div className="flex flex-wrap gap-1" data-row={index}>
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
        className="min-w-0 flex-1 rounded border bg-background px-2 py-1 font-code"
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
        className="rounded border bg-background px-2 py-1"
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
        className="min-w-0 flex-1 rounded border bg-background px-2 py-1 font-code"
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
    <fieldset className="flex flex-col gap-1 rounded border p-2">
      <legend>{t('workflowEditor.condition.title', { to })}</legend>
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
      <div className="flex flex-wrap items-center gap-2">
        <Button
          variant="outline"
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
