import { AlertTriangle, Clock, Eye, ShieldOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Callout } from '@/shared/components/Callout';
import type { SettingsView } from '../types/installation-settings';

/**
 * What holds for the whole section, said above it (S-88, S-93, S-98, S-136): read-only for whoever
 * is not an operator, the table ignored by `--env-only`, changes that wait for the next boot, stored
 * values the boot refused.
 */
export function SettingsCallouts({
  view,
}: {
  readonly view: SettingsView;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const rejected = view.settings.filter((setting) => setting.rejectedAtBoot !== null).length;
  const callouts = [
    !view.canEdit && (
      <Callout key="readOnly" icon={Eye} title={t('installationSettings.callout.readOnlyTitle')}>
        {t('installationSettings.callout.readOnly')}
      </Callout>
    ),
    view.tableIgnored && (
      <Callout
        key="envOnly"
        tone="warning"
        icon={ShieldOff}
        title={t('installationSettings.callout.envOnlyTitle')}
      >
        {t('installationSettings.callout.envOnly')}
      </Callout>
    ),
    view.pendingRestart > 0 && (
      <Callout
        key="pending"
        tone="warning"
        icon={Clock}
        title={t('installationSettings.callout.pendingTitle', { count: view.pendingRestart })}
      >
        {t('installationSettings.callout.pending')}
      </Callout>
    ),
    rejected > 0 && (
      <Callout
        key="rejected"
        tone="destructive"
        icon={AlertTriangle}
        title={t('installationSettings.callout.rejectedTitle', { count: rejected })}
      >
        {t('installationSettings.callout.rejected')}
      </Callout>
    ),
  ].filter(Boolean);

  return callouts.length === 0 ? null : <div className="flex flex-col gap-2">{callouts}</div>;
}
