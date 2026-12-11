import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { CONFIRM_OPTIONS, DECISION_TEXT_MAX, needsText, textOf } from '../lib/decision-answers';
import { consequenceOf, labelOf, promptOf } from '../lib/decision-text';
import { ChoiceInput } from './ChoiceInput';
import { DecisionListField } from './DecisionListField';
import type { DecisionDraft, DecisionQuestion, DecisionRecommendation } from '../types/decision';

export interface DecisionQuestionFieldProps {
  readonly question: DecisionQuestion;
  readonly draft: DecisionDraft;
  readonly disabled: boolean;
  onChoose(optionId: string): void;
  onText(text: string): void;
  onOther(other: string | null): void;
  /** The list of a `list` question, edited (plan 34, D-31). */
  onItems(items: readonly string[]): void;
  /** A key pressed on an option — the card's shortcuts (D-18). */
  onKey(key: string): boolean;
}

/** Whether an option is what whoever opened the decision recommends. */
function isRecommended(question: DecisionQuestion, optionId: string): boolean {
  const recommendation = question.recommendation;

  return (
    recommendation !== null &&
    (recommendation.option === optionId || recommendation.options.includes(optionId))
  );
}

/**
 * One question of a decision (B-14, D-04): radios for a single choice and for yes or no, checkboxes
 * for several, a text area for free text or for an option that asks one — the recommended option
 * marked, with why and how sure, never chosen for the person.
 */
export function DecisionQuestionField({
  question,
  draft,
  disabled,
  onChoose,
  onText,
  onOther,
  onItems,
  onKey,
}: DecisionQuestionFieldProps): React.JSX.Element {
  const { t } = useTranslation();
  const selected = draft.selected[question.id] ?? [];
  const other = draft.other[question.id] ?? null;
  const multi = question.kind === 'multi';
  if (question.kind === 'list') {
    return (
      <DecisionListField
        question={question}
        draft={draft}
        disabled={disabled}
        onChoose={onChoose}
        onItems={onItems}
        onKey={onKey}
      />
    );
  }
  const choices =
    question.kind === 'confirm'
      ? CONFIRM_OPTIONS.map((id) => ({
          id,
          label: t(`decisions.confirm.${id}`),
          description: null,
          consequence: null,
        }))
      : question.options.map((option) => ({
          id: option.id,
          label: labelOf(t, option),
          description: option.description,
          consequence: consequenceOf(t, option),
        }));

  return (
    <fieldset className="flex flex-col gap-2" data-question={question.id} disabled={disabled}>
      <legend className="mb-1 text-ui-sm font-medium">{promptOf(t, question)}</legend>
      {question.kind === null ? (
        <p className="text-ui-sm text-muted-foreground">{t('decisions.card.unknownKind')}</p>
      ) : null}
      {choices.map((option, index) => (
        <label
          key={option.id}
          className={cn(
            'flex cursor-pointer items-start gap-2 rounded-md border p-2 text-ui-sm',
            isRecommended(question, option.id) && 'border-primary',
          )}
        >
          <ChoiceInput
            type={multi ? 'checkbox' : 'radio'}
            name={question.id}
            value={option.id}
            index={index}
            checked={selected.includes(option.id)}
            onChoose={onChoose}
            onKey={onKey}
          />
          <span className="flex flex-col gap-0.5">
            <span>
              {option.label}
              {isRecommended(question, option.id) ? (
                <span className="ml-2 text-ui-xs text-primary">
                  {t('decisions.card.recommended')}
                </span>
              ) : null}
            </span>
            {option.description === null ? null : (
              <span className="text-muted-foreground">{option.description}</span>
            )}
            {option.consequence === null ? null : (
              <span className="text-ui-xs text-muted-foreground">
                {t('decisions.card.consequence', { consequence: option.consequence })}
              </span>
            )}
          </span>
        </label>
      ))}
      {question.recommendation === null ? null : (
        <p className="text-ui-xs text-muted-foreground">{whyOf(t, question.recommendation)}</p>
      )}
      {question.allowOther ? (
        <label className="flex flex-col gap-1 text-ui-sm">
          {t('decisions.card.other')}
          <input
            type="text"
            className="rounded-md border bg-background p-1"
            value={other ?? ''}
            maxLength={2_000}
            onChange={(event) => {
              onOther(event.target.value === '' ? null : event.target.value);
            }}
          />
        </label>
      ) : null}
      {needsText(question, draft) ? (
        <label className="flex flex-col gap-1 text-ui-sm">
          {t('decisions.card.text')}
          <textarea
            className="min-h-20 rounded-md border bg-background p-2"
            value={textOf(question, draft)}
            maxLength={DECISION_TEXT_MAX}
            onChange={(event) => {
              onText(event.target.value);
            }}
          />
        </label>
      ) : null}
    </fieldset>
  );
}

/**
 * Why the recommendation, and how sure: a recommendation the system makes on its own — the preflight,
 * a verification — has no why to give, and says only how sure it is.
 */
function whyOf(t: TFunction, recommendation: DecisionRecommendation): string {
  const confidence = t(`decisions.confidence.${recommendation.confidence}`);
  return recommendation.why.trim() === ''
    ? t('decisions.card.sure', { confidence })
    : t('decisions.card.why', { why: recommendation.why, confidence });
}
