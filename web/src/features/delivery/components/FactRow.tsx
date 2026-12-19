import { useTranslation } from 'react-i18next';

import { InfoTip } from '@/shared/components/InfoTip';

export interface FactRowProps {
  /** The id the search of Settings takes the person to (`setting-<id>`). */
  readonly id: string;
  /** Translated — what the row is, and the tip that says what it is for. */
  readonly label: string;
  readonly tip: string;
  /** The value, with its state — a badge, an address, a time. */
  readonly children: React.ReactNode;
  /** What the value means, under it. */
  readonly note?: React.ReactNode;
}

/** One fact of a section: its name with a tip, its value and state on the same line, and a note. */
export function FactRow({ id, label, tip, children, note }: FactRowProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <li id={`setting-${id}`} tabIndex={-1} className="flex flex-col gap-1 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1 text-ui font-ui-strong">
          {label}
          <InfoTip
            label={t('mail.settings.about', { item: label })}
            sections={[{ heading: t('mail.settings.what'), body: tip }]}
          />
        </span>
        <span className="flex min-w-0 flex-wrap items-center gap-2 text-ui">{children}</span>
      </div>
      {note !== undefined && <div className="text-ui-sm text-muted-foreground">{note}</div>}
    </li>
  );
}
