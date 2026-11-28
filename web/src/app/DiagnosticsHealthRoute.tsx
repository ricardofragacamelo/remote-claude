import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';

import {
  engineHealthExtensions,
  HEALTH_SHORTCUT_COMMANDS,
  HealthScreen,
  healthScreenHelp,
} from '@/features/diagnostics';
import { ScreenFrame } from '@/shared/components/ScreenFrame';
import { useRegistry } from '@/shared/hooks/useRegistry';
import { DiagnosticsNav } from './DiagnosticsNav';
import { useShellShortcuts } from './screen-shortcuts';

/**
 * `/diagnostics/health` — the screen "Logs and diagnostics" opens on (plan 18, D-08): the state of
 * the installation now, item by item, with what each means and what to do, the round trip, this
 * browser and the diagnostic report (F3). Its help has a part per check, and whatever the engines'
 * extensions add — the probe that spends quota (B-31).
 */
export function DiagnosticsHealthRoute(): React.JSX.Element {
  const { t } = useTranslation();
  const shortcuts = useShellShortcuts(HEALTH_SHORTCUT_COMMANDS);
  const extensions = useRegistry(engineHealthExtensions);
  const extra = useMemo(() => healthScreenHelp(t, extensions), [t, extensions]);

  return (
    <ScreenFrame
      title={t('diagnostics.health.title')}
      purpose={t('diagnostics.health.purpose')}
      help="diagnostics.help"
      shortcuts={shortcuts}
      extra={extra}
    >
      <DiagnosticsNav />
      <HealthScreen />
    </ScreenFrame>
  );
}
