import { Bug } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { StatusBarButton } from '@/shared/components/StatusBarButton';
import { useBrowserDebug } from '../hooks/useBrowserDebug';
import { clockTime } from '../lib/log-format';

/**
 * "Debug in this browser" on, in the status bar (plan 18, B-21, S-75, D-12): until when, and one
 * press switches it off. For anybody who switched it on — it is this tab's.
 */
export function BrowserDebugStatusItem(): React.JSX.Element | null {
  const { t, i18n } = useTranslation();
  const debug = useBrowserDebug();

  if (debug.until === null) {
    return null;
  }

  const time = clockTime(new Date(debug.until).toISOString(), i18n.language);

  return (
    <StatusBarButton
      icon={Bug}
      label={t('diagnostics.status.browserDebug', { time })}
      onClick={debug.disable}
    >
      {t('diagnostics.status.browserDebugShort')}
    </StatusBarButton>
  );
}
