import { useTranslation } from 'react-i18next';

import { EditableList } from '@/features/workflow';
import { ChoiceInput } from './ChoiceInput';
import { isRunnable, itemsOf, LIST_OPTIONS } from '../lib/decision-answers';
import { promptOf } from '../lib/decision-text';
import type { DecisionDraft, DecisionQuestion } from '../types/decision';

export interface DecisionListFieldProps {
  readonly question: DecisionQuestion;
  readonly draft: DecisionDraft;
  readonly disabled: boolean;
  onChoose(optionId: string): void;
  onItems(items: readonly string[]): void;
  onKey(key: string): boolean;
}

/** The words of each answer of a list — named in full so the i18n check sees each key. */
const LIST_OPTION_KEYS: Readonly<Record<(typeof LIST_OPTIONS)[number], string>> = {
  approve: 'decisions.list.approve',
  reject: 'decisions.list.reject',
};

/** Why the proposed list cannot run as it is — named in full so the i18n check sees each key. */
const NOTICE_KEYS: Readonly<Record<'empty' | 'tooMany', string>> = {
  empty: 'decisions.list.empty',
  tooMany: 'decisions.list.tooMany',
};

/**
 * A `list` question (plan 34, D-31, S-192): the batches a planner proposed, to cut, reorder and
 * rename, then approved as edited — or rejected. Why the proposal cannot run as it is, when it
 * cannot, is said above it; "Approve" asks for a list that can run.
 */
export function DecisionListField({
  question,
  draft,
  disabled,
  onChoose,
  onItems,
  onKey,
}: DecisionListFieldProps): React.JSX.Element {
  const { t } = useTranslation();
  const items = itemsOf(question, draft);
  const selected = draft.selected[question.id] ?? [];
  const max = question.itemsMax;
  return (
    <fieldset
      className="flex flex-col gap-2 text-ui-sm"
      data-question={question.id}
      disabled={disabled}
    >
      <legend className="mb-1 font-medium">{promptOf(t, question)}</legend>
      {question.itemsNotice !== null && (
        <p role="note" className="text-destructive">
          {t(NOTICE_KEYS[question.itemsNotice], { max })}
        </p>
      )}
      <EditableList items={items} disabled={disabled} onChange={onItems} />
      <p className="text-muted-foreground">
        {max === null
          ? t('decisions.list.count', { count: items.length })
          : t('decisions.list.countOf', { count: items.length, max })}
      </p>
      {LIST_OPTIONS.map((id, index) => (
        <label key={id} className="flex cursor-pointer items-center gap-2 rounded-md border p-2">
          <ChoiceInput
            type="radio"
            name={question.id}
            value={id}
            index={index}
            checked={selected.includes(id)}
            disabled={id === 'approve' && !isRunnable(question, items)}
            onChoose={onChoose}
            onKey={onKey}
          />
          {t(LIST_OPTION_KEYS[id])}
        </label>
      ))}
    </fieldset>
  );
}
