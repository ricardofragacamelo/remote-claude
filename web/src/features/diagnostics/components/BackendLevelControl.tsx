import { useState } from 'react';
import type { RefObject } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { LearnMore } from '@/shared/components/LearnMore';
import { agoFrom } from '@/shared/lib/relative-time';
import { useBackendLogLevel } from '../hooks/useBackendLogLevel';
import { LEVEL_KEYS } from '../lib/log-levels';
import { LOGS_HELP } from '../lib/logs-help';
import { LOG_LEVELS } from '../lib/logs-search';
import type { LogLevel } from '../lib/logs-search';
import type { LogLevelState } from '../types/logs';

export interface BackendLevelControlProps {
  readonly state: LogLevelState;
  readonly locale: string;

  /** Where "Logs: set the backend level" puts the focus. */
  readonly select?: RefObject<HTMLSelectElement | null>;
}

/**
 * The backend's level, for the operator (plan 18, B-21, S-74, D-06): what it is and what it was born
 * with, a level to pick — and **no deadline**: a raised level stays until somebody puts it back or the
 * backend restarts, so the screen says since when and by whom, and "back to configured" is one press.
 */
export function BackendLevelControl({
  state,
  locale,
  select,
}: BackendLevelControlProps): React.JSX.Element {
  const { t } = useTranslation();
  const level = useBackendLogLevel();
  const [picked, setPicked] = useState<LogLevel>(state.current === 'debug' ? 'trace' : 'debug');

  return (
    <section aria-labelledby="logs-backend-level" className="flex flex-col gap-2">
      <h2 id="logs-backend-level" className="text-ui font-ui-strong">
        {t('diagnostics.logs.backendLevel')}
      </h2>
      <p className="text-ui-sm">
        {t('diagnostics.logs.levelNow', {
          current: t(LEVEL_KEYS[state.current]),
          configured: t(LEVEL_KEYS[state.configured]),
        })}
      </p>
      {state.elevatedSince !== null && (
        <p role="status" className="text-ui-sm text-warning">
          {t('diagnostics.logs.levelChanged', {
            ago: agoFrom(state.elevatedSince, new Date(), locale),
            who: state.changedBy ?? '',
          })}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <label className="flex flex-col gap-1 text-ui-sm">
          {t('diagnostics.logs.pickLevel')}
          <select
            ref={select}
            className="h-10 rounded-lg border border-border bg-transparent px-3 text-ui md:h-8"
            value={picked}
            onChange={(event) => {
              setPicked(event.target.value as LogLevel);
            }}
          >
            {LOG_LEVELS.map((each) => (
              <option key={each} value={each}>
                {t(LEVEL_KEYS[each])}
              </option>
            ))}
          </select>
        </label>
        <Button
          variant="outline"
          disabled={level.isPending || picked === state.current}
          onClick={() => {
            level.change(picked);
          }}
        >
          {t('diagnostics.logs.setLevel')}
        </Button>
        {state.elevatedSince !== null && (
          <Button variant="outline" disabled={level.isPending} onClick={level.revert}>
            {t('diagnostics.logs.revertLevel', { level: t(LEVEL_KEYS[state.configured]) })}
          </Button>
        )}
      </div>
      <p className="text-ui-xs text-muted-foreground">{t('diagnostics.logs.levelNoDeadline')}</p>
      {level.error !== null && (
        <p role="alert" className="text-ui-sm text-destructive">
          {t(level.error.messageKey, level.error.params)}
        </p>
      )}
      <LearnMore section={LOGS_HELP.levels} topic={t('diagnostics.logs.backendLevel')} />
    </section>
  );
}
