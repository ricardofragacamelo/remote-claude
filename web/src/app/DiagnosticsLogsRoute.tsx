import { useCallback, useMemo } from 'react';
import { useNavigate, useRouterState, useSearch } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import {
  LOG_SHORTCUT_COMMANDS,
  LogsScreen,
  logsScreenHelp,
  useDroppedFilters,
} from '@/features/diagnostics';
import type { LogsSearch } from '@/features/diagnostics';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { DiagnosticsNav } from './DiagnosticsNav';
import { useShellShortcuts } from './screen-shortcuts';

/**
 * `/diagnostics/logs` — the backend's own log (plan 18, D-08, F2). Its filters are the **search** of
 * the address, validated by the router (`validateLogsSearch`): a filter that cannot be read is
 * dropped and the screen says which, translated, instead of failing — the rest of the link still
 * opens (S-05) —, and a link reproduces the view (S-63). Its help is written for somebody who never
 * saw the product, and lists the screen's own shortcuts from the registry (B-23).
 */
export function DiagnosticsLogsRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const search = useSearch({ from: '/_frame/diagnostics/logs' });
  const navigate = useNavigate();
  const href = useRouterState({ select: (state) => state.location.href });
  const dropped = useDroppedFilters(search);
  const shortcuts = useShellShortcuts(LOG_SHORTCUT_COMMANDS);
  const extra = useMemo(() => logsScreenHelp(t), [t]);

  const onSearch = useCallback(
    (next: LogsSearch, options?: { readonly replace?: boolean }) => {
      void navigate({ to: '/diagnostics/logs', search: next, replace: options?.replace === true });
    },
    [navigate],
  );

  return (
    <ScreenFrame
      title={t('diagnostics.logs.title')}
      purpose={t('diagnostics.logs.purpose')}
      help="diagnostics.logsHelp"
      shortcuts={shortcuts}
      extra={extra}
    >
      <DiagnosticsNav />
      {dropped.length > 0 && (
        <p
          role="status"
          className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-ui"
        >
          {t('diagnostics.logs.dropped', { names: dropped.join(', ') })}
        </p>
      )}
      <LogsScreen
        search={search}
        onSearch={onSearch}
        viewLink={new URL(href, globalThis.location.origin).toString()}
      />
    </ScreenFrame>
  );
}
