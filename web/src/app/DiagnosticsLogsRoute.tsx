import { useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { useDroppedFilters } from '@/features/diagnostics';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { DiagnosticsNav } from './DiagnosticsNav';
import { useFramedScreen } from './screen-shortcuts';

/**
 * `/diagnostics/logs` — the backend's own log (plan 18, D-08). Its filters are the **search** of the
 * address, validated by the router (`validateLogsSearch`): a filter that cannot be read is dropped
 * and the screen says which, translated, instead of failing — the rest of the link still opens
 * (S-05). The viewer itself arrives with plan 18's F2.
 */
export function DiagnosticsLogsRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const frame = useFramedScreen('diagnostics.logs.title', 'diagnostics.logs.purpose');
  const dropped = useDroppedFilters(useSearch({ from: '/_frame/diagnostics/logs' }));

  return (
    <ScreenFrame help="diagnostics.logsHelp" {...frame}>
      <DiagnosticsNav />
      {dropped.length > 0 && (
        <p
          role="status"
          className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-ui"
        >
          {t('diagnostics.logs.dropped', { names: dropped.join(', ') })}
        </p>
      )}
    </ScreenFrame>
  );
}
