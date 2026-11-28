import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import { ErrorState } from '@/shared/components/ErrorState';
import { Skeleton } from '@/shared/components/ui/skeleton';
import { useRegistry } from '@/shared/hooks/useRegistry';
import { useBrowserFacts } from '../hooks/useBrowserFacts';
import { useHealth } from '../hooks/useHealth';
import { useHealthCommands } from '../hooks/useHealthCommands';
import { useLogCapabilities } from '../hooks/useLogCapabilities';
import { engineHealthExtensions } from '../lib/engine-health';
import { groupsOf } from '../lib/health-view';
import { BrowserPanel } from './BrowserPanel';
import { ConnectionPanel } from './ConnectionPanel';
import { DiagnosticReportPanel } from './DiagnosticReportPanel';
import { HealthGroups } from './HealthGroups';
import { HealthSummary } from './HealthSummary';
import { PingPanel } from './PingPanel';

/** How many cards the loading state holds the place of — the grid keeps its shape. */
const SKELETON_CARDS = 6;

/** The cards of the loading state: the grid in its place, nothing jumping when the report comes. */
function HealthSkeleton(): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div role="status" aria-label={t('diagnostics.health.loading')} className="flex flex-col gap-2">
      {Array.from({ length: SKELETON_CARDS }, (_, card) => (
        <Skeleton key={card} className="h-20 w-full" />
      ))}
    </div>
  );
}

/**
 * `/diagnostics/health` (plan 18, F3): the state of the installation now, item by item — what each
 * one means, what to do when it fails and the way to its lines in the log —, the round trip, this
 * browser, and the report a request for help carries. The action of an engine (the probe of one
 * agent) comes from the registry its extension fills; this screen never names one.
 */
export function HealthScreen(): React.JSX.Element {
  const health = useHealth();
  const capabilities = useLogCapabilities().capabilities;
  const extensions = useRegistry(engineHealthExtensions);
  const facts = useBrowserFacts();
  const operator = capabilities?.operator === true;

  useHealthCommands(health.checkAgain, health.running !== null);

  // The engine's name is the one the item carries — `describe()`'s, the same `GET /engines` says —
  // so the screen does not reach into the sessions' feature for it (D-51).
  const groups = useMemo(() => groupsOf(health.report?.items ?? []), [health.report]);

  return (
    <div className="flex flex-col gap-4">
      <HealthSummary health={health} />
      {health.error !== null && <ErrorState error={health.error} onRetry={health.reload} />}
      {health.isLoading ? (
        <HealthSkeleton />
      ) : (
        <HealthGroups groups={groups} health={health} operator={operator} extensions={extensions} />
      )}
      <DiagnosticReportPanel
        report={health.report}
        capabilities={capabilities}
        backendVersion={facts.serverVersion}
        webVersion={facts.webVersion}
      />
      <PingPanel />
      <ConnectionPanel />
      <BrowserPanel />
    </div>
  );
}
