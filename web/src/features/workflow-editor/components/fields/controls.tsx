import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowActionField } from '@remote-claude/contracts';

import { WorkflowFolder } from '@/features/workflow';
import { ChoiceSelect, FORM_CONTROL, formControlBorder } from '@/shared/components/ChoiceSelect';
import { cn } from '@/shared/lib/utils';
import { catalogText } from '../../lib/catalog-text';
import { optionHelp, optionLabel } from '../../lib/field-texts';
import type { ScopeOption } from '../../lib/scope-options';
import { insertedAt, useInsertion } from './value-insertion';

/** What every control is handed. */
export interface ControlProps {
  readonly id: string;
  readonly field: WorkflowActionField;
  readonly value: unknown;
  readonly invalid: boolean;
  /** The other fields of the object it is one of — the model an effort is chosen for. */
  readonly siblings?: Readonly<Record<string, unknown>> | undefined;
  /** The dotted path of the field — what the workflow gives it depends on where it is. */
  readonly path?: string | undefined;
  /** The value changed — already the shape the text writes; `undefined` takes it out. */
  commit(value: unknown): void;
}

/** The one look every input and select of the editor's forms has. */
export { ChoiceSelect } from '@/shared/components/ChoiceSelect';
export { FORM_CONTROL as CONTROL, formControlBorder as controlBorder };

export function asText(value: unknown): string {
  if (value === undefined || value === null) {
    return '';
  }
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/**
 * The text in a field, kept while the person writes, and replaced by the text of the workflow when it
 * changes elsewhere — undone, written in the text, proposed — unless they are still writing in it.
 */
export function useDraft(value: unknown): {
  readonly draft: string;
  setDraft(text: string): void;
  setWriting(writing: boolean): void;
} {
  const shown = asText(value);
  const [draft, setDraft] = useState(shown);
  const [seen, setSeen] = useState(shown);
  const [writing, setWriting] = useState(false);
  if (shown !== seen) {
    setSeen(shown);
    if (!writing) {
      setDraft(shown);
    }
  }
  return { draft, setDraft, setWriting };
}

/** A trimmed text, or `undefined` when nothing is left — what a line of text commits. */
export const trimmedOrNone = (draft: string): string | undefined =>
  draft.trim() === '' ? undefined : draft.trim();

/**
 * A line of text kept as a draft while the person writes, and committed — read by [read] — when they
 * leave it; the text of the workflow replaces the draft when it changes elsewhere.
 */
export function DraftInput({
  value,
  invalid,
  read,
  commit,
  className,
  insertable = false,
  ...attributes
}: {
  readonly value: unknown;
  readonly invalid: boolean;
  read(draft: string): unknown;
  commit(value: unknown): void;
  readonly className?: string | undefined;
  /** "Available data" may insert into it at its cursor (plan 42, D-10). */
  readonly insertable?: boolean;
} & Omit<
  React.InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'onFocus' | 'onBlur' | 'className'
>): React.JSX.Element {
  const { draft, setDraft, setWriting } = useDraft(value);
  const insertion = useInsertion();
  const focused = (event: React.FocusEvent<HTMLInputElement>): void => {
    setWriting(true);
    const element = event.currentTarget;
    if (insertable) {
      insertion?.focused({
        element,
        insert: (token) => {
          const next = insertedAt(element.value, element, token);
          setDraft(next);
          commit(read(next));
        },
      });
    }
  };
  return (
    <input
      {...attributes}
      value={draft}
      spellCheck={false}
      aria-invalid={invalid}
      className={cn(FORM_CONTROL, formControlBorder(invalid), className)}
      onFocus={focused}
      onChange={(event) => {
        setDraft(event.target.value);
      }}
      onBlur={() => {
        setWriting(false);
        commit(read(draft));
      }}
    />
  );
}

/** "Not chosen" and each value of [field], by its name on screen. */
function FixedOptions({ field }: { readonly field: WorkflowActionField }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <option value="">{t('workflowEditor.field.notChosen')}</option>
      {field.options.map((option) => (
        <option key={option} value={option}>
          {optionLabel(t, field.name, option)}
        </option>
      ))}
    </>
  );
}

/**
 * What a number field reads its draft as: a number, or the text as written — which the check of the
 * field then refuses (a field of the format that takes a template is a text, never a number).
 */
function numberOf(draft: string): unknown {
  if (draft.trim() === '') return undefined;
  const number = Number(draft);
  return Number.isFinite(number) ? number : draft;
}

/** A line of text, a number, a duration or a template — committed when the person leaves it. */
export function TextControl({
  id,
  field,
  value,
  invalid,
  commit,
  completions = [],
}: ControlProps & { readonly completions?: readonly ScopeOption[] }): React.JSX.Element {
  const { t } = useTranslation();
  const template = field.type === 'template';
  const list = template && completions.length > 0 ? `${id}-list` : undefined;
  const placeholders: Partial<Record<WorkflowActionField['type'], string>> = {
    duration: t('workflowEditor.field.durationExample'),
    template: t('workflowEditor.field.templateExample', { example: '{{ inputs.name }}' }),
  };
  return (
    <>
      <DraftInput
        id={id}
        value={value}
        list={list}
        insertable={template}
        inputMode={field.type === 'number' ? 'numeric' : undefined}
        placeholder={placeholders[field.type]}
        invalid={invalid}
        className={template ? 'font-mono' : undefined}
        read={(draft) =>
          field.type === 'number' ? numberOf(draft) : draft === '' ? undefined : draft
        }
        commit={commit}
      />
      {list !== undefined && (
        <datalist id={list}>
          {completions.map((option) => (
            <option key={option.value} value={option.value} label={optionHint(option)} />
          ))}
        </datalist>
      )}
    </>
  );
}

/** What an option says beside its template: its type, and what it is. */
export function optionHint(option: ScopeOption): string {
  return option.description === null ? option.type : `${option.type} · ${option.description}`;
}

/** Yes or no, said beside the box. */
export function BooleanControl({ id, field, value, commit }: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <label className="flex min-h-touch items-center gap-2 text-ui md:min-h-8">
      <input
        id={id}
        type="checkbox"
        className="size-4"
        checked={value === true}
        onChange={(event) => {
          commit(event.target.checked ? true : field.required ? false : undefined);
        }}
      />
      {value === true ? t('workflowEditor.field.yes') : t('workflowEditor.field.no')}
    </label>
  );
}

/** One of a fixed set: each value by its name on screen, and what the chosen one does, under it. */
export function EnumControl({
  id,
  field,
  value,
  invalid,
  commit,
}: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  const chosen = typeof value === 'string' ? value : '';
  return (
    <>
      <ChoiceSelect
        id={id}
        value={chosen}
        invalid={invalid}
        onPick={(next) => {
          commit(next ?? undefined);
        }}
      >
        <FixedOptions field={field} />
      </ChoiceSelect>
      {chosen !== '' && field.options.includes(chosen) && (
        <p className="text-ui-xs text-muted-foreground">{optionHelp(t, field.name, chosen)}</p>
      )}
    </>
  );
}

/** The engines this installation has — never a name typed by hand; empty is the default one. */
export function EngineControl({
  id,
  value,
  invalid,
  commit,
  engines,
}: ControlProps & {
  readonly engines: readonly { readonly id: string; readonly name: string }[];
}): React.JSX.Element {
  const { t } = useTranslation();
  const chosen = typeof value === 'string' ? value : '';
  const known = engines.some((engine) => engine.id === chosen);
  return (
    <ChoiceSelect
      id={id}
      value={chosen}
      invalid={invalid}
      onPick={(next) => {
        commit(next ?? undefined);
      }}
    >
      <option value="">{t('workflowEditor.field.defaultEngine')}</option>
      {!known && chosen !== '' && <option value={chosen}>{chosen}</option>}
      {engines.map((engine) => (
        <option key={engine.id} value={engine.id}>
          {engine.name}
        </option>
      ))}
    </ChoiceSelect>
  );
}

/** One of the folders this user may open. */
export function PathControl({ field, value, commit }: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <WorkflowFolder
      label={catalogText(t, field.labelKey)}
      labelHidden
      noneLabel={t('workflowEditor.form.noFolder')}
      value={typeof value === 'string' && value !== '' ? value : undefined}
      onChange={(folder) => {
        commit(folder);
      }}
    />
  );
}

/**
 * What a step does when it fails or runs out of tries: one of the fixed ways (`fail`, `continue`),
 * or to go to another step — chosen from the steps, never typed.
 */
export function FallbackControl({
  id,
  field,
  value,
  commit,
  steps,
}: ControlProps & { readonly steps: readonly string[] }): React.JSX.Element {
  const { t } = useTranslation();
  const goto =
    typeof value === 'object' && value !== null
      ? String((value as { goto?: unknown }).goto ?? '')
      : '';
  const chosen = goto !== '' ? '$goto' : typeof value === 'string' ? value : '';
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <div className="flex flex-col gap-2 sm:flex-row">
        <ChoiceSelect
          id={id}
          value={chosen}
          className={chosen === '$goto' && 'sm:w-1/2'}
          onPick={(next) => {
            commit(next === '$goto' ? { goto: steps[0] ?? '' } : (next ?? undefined));
          }}
        >
          <FixedOptions field={field} />
          <option value="$goto">{t('workflowEditor.field.goto')}</option>
        </ChoiceSelect>
        {chosen === '$goto' && (
          <ChoiceSelect
            aria-label={t('workflowEditor.field.gotoStep')}
            value={goto}
            className="sm:w-1/2"
            onPick={(next) => {
              commit({ goto: next ?? '' });
            }}
          >
            {steps.map((step) => (
              <option key={step} value={step}>
                {step}
              </option>
            ))}
          </ChoiceSelect>
        )}
      </div>
      {chosen !== '' && (
        <p className="text-ui-xs text-muted-foreground">
          {chosen === '$goto'
            ? t('workflowEditor.field.gotoHelp')
            : optionHelp(t, field.name, chosen)}
        </p>
      )}
    </div>
  );
}
