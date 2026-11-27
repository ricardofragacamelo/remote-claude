import { ArrowDown, ArrowUp, CaseSensitive, Regex, WholeWord, X } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { IconButton } from '@/shared/components/IconButton';
import { useTerminalFind } from '../hooks/useTerminalFind';
import type { TerminalFind } from '../hooks/useTerminalFind';
import type { FindOptions } from '../types/view';

export interface TerminalFindBarProps {
  readonly folder: string;
  readonly terminalKey: string;
}

const TOGGLES: readonly {
  readonly option: keyof FindOptions;
  readonly labelKey: string;
  readonly icon: typeof Regex;
}[] = [
  { option: 'caseSensitive', labelKey: 'terminal.find.caseSensitive', icon: CaseSensitive },
  { option: 'wholeWord', labelKey: 'terminal.find.wholeWord', icon: WholeWord },
  { option: 'regex', labelKey: 'terminal.find.regex', icon: Regex },
];

/** What `Enter`, `Shift+Enter` and `Esc` do in the field. */
function findKeys(find: TerminalFind, backwards: boolean): Readonly<Record<string, () => void>> {
  return { Enter: backwards ? find.previous : find.next, Escape: find.close };
}

/**
 * Find in the scrollback (plan 12, B-19, S-143): regex, case, whole word, every match lit, next and
 * previous, how many — and "no results". A regular expression that does not compile is said beside
 * the field, and the terminal is left as it was (S-144). `Enter` is next, `Shift+Enter` previous,
 * `Esc` closes and gives the focus back to the terminal.
 */
export function TerminalFindBar({
  folder,
  terminalKey,
}: TerminalFindBarProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const find = useTerminalFind(folder, terminalKey);
  const field = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (find.open) field.current?.focus();
  }, [find.open]);

  if (!find.open) {
    return null;
  }

  const counter =
    find.query === '' || find.invalid
      ? null
      : find.result === null || find.result.count === 0
        ? t('terminal.find.none')
        : t('terminal.find.count', { index: find.result.index + 1, count: find.result.count });

  return (
    <div
      role="search"
      aria-label={t('terminal.find.label')}
      className="flex flex-wrap items-center gap-1 border-b border-border px-2 py-1"
    >
      <input
        ref={field}
        type="search"
        aria-label={t('terminal.find.field')}
        aria-invalid={find.invalid}
        aria-describedby={find.invalid ? `terminal-find-${terminalKey}` : undefined}
        placeholder={t('terminal.find.field')}
        value={find.query}
        className="h-row min-w-0 flex-1 rounded-sm border border-border bg-background px-1 text-ui"
        onKeyDown={(event) => {
          const act = findKeys(find, event.shiftKey)[event.key];
          if (act !== undefined) {
            event.preventDefault();
            act();
          }
        }}
        onChange={(event) => {
          find.setQuery(event.target.value);
        }}
      />
      {TOGGLES.map(({ option, labelKey, icon }) => (
        <IconButton
          key={option}
          label={t(labelKey)}
          icon={icon}
          aria-pressed={find.options[option]}
          onClick={() => {
            find.toggle(option);
          }}
        />
      ))}
      {counter !== null && (
        <span role="status" className="px-1 text-ui-sm text-muted-foreground">
          {counter}
        </span>
      )}
      <IconButton label={t('terminal.find.previous')} icon={ArrowUp} onClick={find.previous} />
      <IconButton label={t('terminal.find.next')} icon={ArrowDown} onClick={find.next} />
      <IconButton label={t('terminal.find.close')} icon={X} onClick={find.close} />
      {find.invalid && (
        <p
          id={`terminal-find-${terminalKey}`}
          role="alert"
          className="w-full text-ui-sm text-destructive"
        >
          {t('terminal.find.invalid')}
        </p>
      )}
    </div>
  );
}
