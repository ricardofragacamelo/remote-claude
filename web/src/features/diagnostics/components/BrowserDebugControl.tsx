import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { LearnMore } from '@/shared/components/LearnMore';
import { useBrowserDebug } from '../hooks/useBrowserDebug';
import { clockTime } from '../lib/log-format';
import { LOGS_HELP } from '../lib/logs-help';

/**
 * "Debug in this browser" (plan 18, B-21, S-75, D-12): for anybody, operator or not — the lines go
 * to this browser's console and never leave it, for thirty minutes, in this tab only.
 */
export function BrowserDebugControl({ locale }: { readonly locale: string }): React.JSX.Element {
  const { t } = useTranslation();
  const debug = useBrowserDebug();

  return (
    <section aria-labelledby="logs-browser-level" className="flex flex-col gap-2">
      <h2 id="logs-browser-level" className="text-ui font-ui-strong">
        {t('diagnostics.logs.browserLevel')}
      </h2>
      <p className="text-ui-sm text-muted-foreground">{t('diagnostics.logs.browserLevelWhat')}</p>
      {debug.until !== null && (
        <p role="status" className="text-ui-sm">
          {t('diagnostics.logs.browserDebugUntil', {
            time: clockTime(new Date(debug.until).toISOString(), locale),
          })}
        </p>
      )}
      <Button
        variant="outline"
        className="self-start"
        aria-pressed={debug.until !== null}
        onClick={debug.toggle}
      >
        {debug.until === null
          ? t('diagnostics.logs.browserDebugOn')
          : t('diagnostics.logs.browserDebugOff')}
      </Button>
      <LearnMore section={LOGS_HELP.browser} topic={t('diagnostics.logs.browserLevel')} />
    </section>
  );
}
