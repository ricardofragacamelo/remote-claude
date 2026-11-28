import { useTranslation } from 'react-i18next';

import { agoOf, instantOf } from '../lib/device-time';
import type { Device } from '../types/device';

/**
 * The last access, relative — "3 min ago" —, the instant in full on hover, and a dot when a socket
 * of the device is open right now (plan 17, D-02). The dot has words for a screen reader.
 */
export function LastSeen({
  device,
  now,
}: {
  readonly device: Device;
  readonly now: number;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();

  return (
    <span className="inline-flex items-center gap-1.5">
      {device.connected && (
        <span className="inline-flex items-center">
          <span className="size-2 rounded-full bg-success" aria-hidden />
          <span className="sr-only">{t('devices.row.connected')}</span>
        </span>
      )}
      <time dateTime={device.lastSeenAt} title={instantOf(device.lastSeenAt, i18n.language)}>
        {agoOf(device.lastSeenAt, now, i18n.language)}
      </time>
    </span>
  );
}
