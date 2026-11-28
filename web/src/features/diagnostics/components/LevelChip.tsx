import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { LEVEL_KEYS, LEVEL_TONE } from '../lib/log-levels';
import type { LogLevel } from '../lib/logs-search';

/** The level of a line, as a short chip in the theme's role for it. */
export function LevelChip({ level }: { readonly level: LogLevel }): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <span
      className={cn(
        'inline-flex w-12 shrink-0 justify-center rounded-sm px-1 font-code text-ui-xs uppercase',
        LEVEL_TONE[level],
      )}
    >
      {t(LEVEL_KEYS[level])}
    </span>
  );
}
