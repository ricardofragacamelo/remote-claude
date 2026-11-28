import { ConnectionPanel, PingPanel } from '@/features/diagnostics';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { DiagnosticsNav } from './DiagnosticsNav';
import { useFramedScreen } from './screen-shortcuts';

/**
 * `/diagnostics/health` — the screen "Logs and diagnostics" opens on (plan 18, D-08): whether the
 * installation is well. Today it holds what plan 06 put there — where the connection stands, the way
 * to reconnect, and the end-to-end round trip that left the home
 * ([06 · D-12](../../../docs/plans/06-workbench/decisions.md#d-12--o-que-a-tela-logs-e-diagnóstico-tem-neste-plano));
 * the checks of the installation, item by item, arrive with plan 18's F3.
 */
export function DiagnosticsHealthRoute(): React.JSX.Element {
  const frame = useFramedScreen('diagnostics.health.title', 'diagnostics.health.purpose');

  return (
    <ScreenFrame help="diagnostics.help" {...frame}>
      <DiagnosticsNav />
      <ConnectionPanel />
      <PingPanel />
    </ScreenFrame>
  );
}
