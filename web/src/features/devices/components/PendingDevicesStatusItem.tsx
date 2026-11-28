import { Smartphone } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { StatusBarButton } from '@/shared/components/StatusBarButton';
import { usePendingDevices } from '../hooks/usePendingDevices';

/**
 * The devices waiting for approval, in the status bar (plan 17, B-22, S-104): how many, and the way
 * to them. Not there when none waits.
 */
export function PendingDevicesStatusItem(): React.JSX.Element | null {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const count = usePendingDevices().length;

  if (count === 0) {
    return null;
  }

  return (
    <StatusBarButton
      icon={Smartphone}
      label={t('devices.badge.label', { count })}
      onClick={() => {
        void navigate({ to: '/devices', search: { status: 'pending', sort: 'lastSeen' } });
      }}
    >
      {count}
    </StatusBarButton>
  );
}
