import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useBrowserDebugCommand } from '../hooks/useBrowserDebugCommand';
import { useLogCapabilities } from '../hooks/useLogCapabilities';
import type { LogsSearch } from '../lib/logs-search';
import { BrowserDebugControl } from './BrowserDebugControl';
import { NotOperatorNotice } from './NotOperatorNotice';
import { OperatorLogs } from './OperatorLogs';

export interface LogsScreenProps {
  readonly search: LogsSearch;
  onSearch(next: LogsSearch, options?: { readonly replace?: boolean }): void;

  /** The address of this view, in full — what "copy link" copies. */
  readonly viewLink: string;
}

/**
 * The backend's log (plan 18, F2): who may read it is known before a line is asked for — an
 * operator gets the viewer, anybody else the reason the log is the operator's (S-64) — and "debug in
 * this browser" is there for everybody, since those lines never leave the browser (D-12).
 */
export function LogsScreen({ search, onSearch, viewLink }: LogsScreenProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const query = useLogCapabilities();
  const capabilities = query.capabilities;

  useBrowserDebugCommand();

  if (query.error !== null) {
    return <ErrorState error={query.error} onRetry={query.reload} />;
  }

  if (capabilities === undefined) {
    return (
      <LoadStatus
        isLoading
        loadingLabel={t('diagnostics.logs.loading')}
        error={null}
        onRetry={query.reload}
        rows={10}
      />
    );
  }

  if (!capabilities.operator) {
    return (
      <>
        <NotOperatorNotice configured={capabilities.operatorsConfigured} />
        <BrowserDebugControl locale={i18n.language} />
      </>
    );
  }

  return (
    <OperatorLogs
      search={search}
      onSearch={onSearch}
      viewLink={viewLink}
      capabilities={capabilities}
    />
  );
}
