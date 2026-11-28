import { useTranslation } from 'react-i18next';
import type { CSSProperties } from 'react';

import { formatTime } from '../lib/log-format';
import type { LogRow } from '../types/logs';

/** A divider the live follow drew: lines that never arrived, or the backend that started again. */
export function LogDivider({
  row,
  index,
  count,
  style,
  locale,
}: {
  readonly row: Exclude<LogRow, { kind: 'entry' }>;
  readonly index: number;
  readonly count: number;
  readonly style: CSSProperties;
  readonly locale: string;
}): React.JSX.Element {
  const { t } = useTranslation();
  const at = formatTime(row.at, 'local', locale, new Date(row.at));

  return (
    <li
      aria-setsize={count}
      aria-posinset={index + 1}
      style={style}
      className="absolute inset-x-0 flex items-center gap-2 border-y border-dashed border-border px-2 text-ui-xs text-muted-foreground"
    >
      {row.kind === 'gap' && t('diagnostics.logs.dividerGap', { count: row.count, at })}
      {row.kind === 'reset' &&
        (row.reason === 'restarted'
          ? t('diagnostics.logs.dividerRestarted', { at })
          : t('diagnostics.logs.dividerDisabled', { at }))}
    </li>
  );
}
