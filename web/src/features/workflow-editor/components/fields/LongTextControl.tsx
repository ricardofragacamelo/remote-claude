import { useLayoutEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { groupedOptions } from '../../lib/scope-options';
import type { ScopeOption } from '../../lib/scope-options';
import { controlBorder, optionHint, useDraft } from './controls';
import type { ControlProps } from './controls';
import { insertedAt, useInsertion } from './value-insertion';

const MIN_ROWS = 4;
const MAX_ROWS = 18;
/** The tallest the box grows before it scrolls, in pixels — about {@link MAX_ROWS} lines. */
const MAX_HEIGHT = 440;

/** The box as tall as what it holds — wrapped lines included —, up to {@link MAX_HEIGHT}. */
function fitHeight(box: HTMLTextAreaElement | null): void {
  if (box === null || box.scrollHeight === 0) return;
  box.style.height = 'auto';
  box.style.height = `${String(Math.min(box.scrollHeight + 2, MAX_HEIGHT))}px`;
}

/** As many rows as the text has, one spare — between {@link MIN_ROWS} and {@link MAX_ROWS}. */
export function rowsOf(text: string): number {
  return Math.min(MAX_ROWS, Math.max(MIN_ROWS, text.split('\n').length + 1));
}

/**
 * A text written at length — a prompt, a note, a body —: a box that grows with it, committed when the
 * person leaves it; and, for a template, "insert a value" puts a step's output or an input where the
 * cursor is.
 */
export function LongTextControl(
  props: ControlProps & { readonly completions?: readonly ScopeOption[] },
): React.JSX.Element {
  const { t } = useTranslation();
  const { draft, setDraft, setWriting } = useDraft(props.value);
  const { id, field, invalid, commit, completions = [] } = props;
  const box = useRef<HTMLTextAreaElement>(null);
  useLayoutEffect(() => {
    fitHeight(box.current);
  }, [draft]);
  const insertable = field.type === 'longTemplate' && completions.length > 0;
  const lines = draft === '' ? 0 : draft.split('\n').length;
  const insertion = useInsertion();
  const insert = (token: string): void => {
    const next = box.current === null ? `${draft}${token}` : insertedAt(draft, box.current, token);
    setDraft(next);
    commit(next);
  };
  const focused = (event: React.FocusEvent<HTMLTextAreaElement>): void => {
    setWriting(true);
    if (field.type === 'longTemplate') {
      // "Available data" inserts where its cursor is (plan 42, D-10).
      insertion?.focused({ element: event.currentTarget, insert });
    }
  };
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <textarea
        ref={box}
        id={id}
        value={draft}
        rows={rowsOf(draft)}
        aria-invalid={invalid}
        placeholder={
          field.type === 'longTemplate'
            ? t('workflowEditor.field.templateExample', { example: '{{ inputs.name }}' })
            : undefined
        }
        className={cn(
          'w-full min-w-0 resize-y rounded-lg border bg-background px-3 py-2 text-ui leading-relaxed',
          'focus-visible:outline-2 focus-visible:outline-ring',
          controlBorder(invalid),
        )}
        onFocus={focused}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={() => {
          setWriting(false);
          commit(draft === '' ? undefined : draft);
        }}
      />
      <div className="flex flex-wrap items-center gap-2">
        {insertable && (
          <select
            aria-label={t('workflowEditor.longText.insert')}
            value=""
            className="h-8 max-w-full rounded-md border border-border bg-background px-2 font-mono text-ui-xs"
            onChange={(event) => {
              if (event.target.value !== '') insert(event.target.value);
            }}
          >
            <option value="">{t('workflowEditor.longText.insert')}</option>
            {groupedOptions(completions).map(({ group, options }) => (
              <optgroup key={group} label={t(`workflowEditor.dataGroup.${group}`)}>
                {options.map((option) => (
                  <option key={option.value} value={option.value} title={optionHint(option)}>
                    {t('workflowEditor.longText.option', {
                      expression: option.expression,
                      type: option.type,
                    })}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        )}
        <span className="ml-auto text-ui-xs text-muted-foreground tabular-nums">
          {t('workflowEditor.longText.lines', { count: lines })}
        </span>
      </div>
      {insertable && (
        <p className="text-ui-xs text-muted-foreground">
          {t('workflowEditor.longText.insertHelp')}
        </p>
      )}
    </div>
  );
}
