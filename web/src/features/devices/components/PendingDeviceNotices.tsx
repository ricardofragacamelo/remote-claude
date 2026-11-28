import { Smartphone } from 'lucide-react';
import { useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

import { useClock } from '@/shared/hooks/useClock';
import { usePendingDevices } from '../hooks/usePendingDevices';
import { untilOf } from '../lib/device-time';

export interface PendingDeviceNoticesProps {
  /** The notification centre closes: the approval opens on the devices screen. */
  onLeave(): void;
}

/**
 * One entry per device waiting, in the notification centre (plan 17, B-22, S-104) — "Pixel 8 is
 * waiting for approval — expires in 6 days" —, each leading to its approval dialog, which approves
 * nothing by itself. A standing notice, not a kept notification: it is gone when nothing waits.
 */
export function PendingDeviceNotices({
  onLeave,
}: PendingDeviceNoticesProps): React.JSX.Element | null {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const now = useClock(false);
  const pending = usePendingDevices();

  if (pending.length === 0) {
    return null;
  }

  return (
    <ul aria-label={t('devices.notice.label')} className="flex flex-col gap-1">
      {pending.map((device) => (
        <li key={device.id}>
          <button
            type="button"
            className="flex w-full items-start gap-2 rounded-md border border-l-2 border-border border-l-primary p-2 text-left text-ui-sm hover:bg-accent/50"
            onClick={() => {
              onLeave();
              void navigate({
                to: '/devices',
                search: { status: 'active', sort: 'lastSeen', device: device.id, approve: true },
              });
            }}
          >
            <Smartphone className="mt-0.5 size-4 shrink-0" aria-hidden />
            {device.pendingExpiresAt === null
              ? t('devices.notice.waiting', { name: device.displayName })
              : t('devices.notice.waitingExpires', {
                  name: device.displayName,
                  in: untilOf(device.pendingExpiresAt, now, i18n.language),
                })}
          </button>
        </li>
      ))}
    </ul>
  );
}
