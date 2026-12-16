import { useState } from 'react';
import { ArrowDown, ArrowUp, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { useFileFinder } from '@/features/search';
import { Button } from '@/shared/components/ui/button';
import { IconButton } from '@/shared/components/IconButton';
import { cn } from '@/shared/lib/utils';
import { FIELD } from '../lib/field-style';

/** How many paths the spec field suggests at once. */
const SUGGESTIONS = 20;

/**
 * A list a person writes, one item per line of the form (plan 34, B-30): added, renamed, moved and
 * removed one by one — the batches of a model.
 */
export function ListField({
  id,
  items,
  invalid,
  onChange,
}: {
  readonly id: string;
  readonly items: readonly string[];
  readonly invalid: boolean;
  onChange(items: readonly string[]): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [draft, setDraft] = useState('');
  const add = (): void => {
    if (draft.trim() !== '') {
      onChange([...items, draft.trim()]);
      setDraft('');
    }
  };
  return (
    <div className="flex flex-col gap-1">
      <EditableList items={items} onChange={onChange} />
      <div className="flex gap-1">
        <input
          id={id}
          className={cn(FIELD, 'min-w-0 flex-1')}
          aria-invalid={invalid}
          placeholder={t('workflow.listField.addPlaceholder')}
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault();
              add();
            }
          }}
        />
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={add}
          disabled={draft.trim() === ''}
        >
          {t('workflow.listField.add')}
        </Button>
      </div>
    </div>
  );
}

/** Each item of a list, renamed in place, moved up or down, or removed. */
export function EditableList({
  items,
  onChange,
  disabled = false,
}: {
  readonly items: readonly string[];
  onChange(items: readonly string[]): void;
  readonly disabled?: boolean;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (items.length === 0) {
    return null;
  }
  const moved = (from: number, to: number): string[] => {
    const next = [...items];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item as string);
    return next;
  };
  return (
    <ol className="flex flex-col gap-1">
      {items.map((item, index) => (
        <li key={`${String(index)}-${String(items.length)}`} className="flex items-center gap-1">
          <span className="w-6 text-right text-muted-foreground">{index + 1}</span>
          <input
            aria-label={t('workflow.listField.item', { number: index + 1 })}
            className={cn(FIELD, 'min-w-0 flex-1')}
            value={item}
            disabled={disabled}
            onChange={(event) =>
              onChange(items.map((each, at) => (at === index ? event.target.value : each)))
            }
          />
          <IconButton
            icon={ArrowUp}
            label={t('workflow.listField.up', { number: index + 1 })}
            disabled={disabled || index === 0}
            onClick={() => onChange(moved(index, index - 1))}
          />
          <IconButton
            icon={ArrowDown}
            label={t('workflow.listField.down', { number: index + 1 })}
            disabled={disabled || index === items.length - 1}
            onClick={() => onChange(moved(index, index + 1))}
          />
          <IconButton
            icon={X}
            label={t('workflow.listField.remove', { number: index + 1 })}
            disabled={disabled}
            onClick={() => onChange(items.filter((_, at) => at !== index))}
          />
        </li>
      ))}
    </ol>
  );
}

/**
 * The spec of a model: a file or a folder **of the folder chosen** (plan 34, B-30, S-178) — what the
 * locator of the workbench finds there, suggested as it is typed. With no folder chosen, it says so.
 */
export function SpecField({
  id,
  folder,
  value,
  invalid,
  onChange,
}: {
  readonly id: string;
  readonly folder: string | null;
  readonly value: string;
  readonly invalid: boolean;
  onChange(value: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const finder = useFileFinder(
    folder,
    folder === null ? null : { query: value, kinds: ['file', 'dir'], limit: SUGGESTIONS },
  );
  const list = `${id}-paths`;
  return (
    <>
      <input
        id={id}
        className={cn(FIELD, 'font-code')}
        list={list}
        disabled={folder === null}
        aria-invalid={invalid}
        aria-describedby={folder === null ? `${id}-hint` : undefined}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
      {folder === null && (
        <span id={`${id}-hint`} className="text-muted-foreground">
          {t('workflow.runForm.chooseFolderFirst')}
        </span>
      )}
      <datalist id={list}>
        {finder.entries.map((entry) => (
          <option key={entry.path} value={entry.path} />
        ))}
      </datalist>
    </>
  );
}
