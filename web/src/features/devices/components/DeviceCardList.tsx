import { useTranslation } from 'react-i18next';

import { cn } from '@/shared/lib/utils';
import { deviceRowId } from '../lib/device-focus';
import { pushDiagnosis } from '../lib/device-view';
import { DeviceStatusChip } from './DeviceStatusChip';
import { DeviceIdentityCell, DeviceRowActions } from './DeviceRowParts';
import { LastSeen } from './LastSeen';
import { PushChip } from './PushChip';
import type { DeviceRowsProps } from './DeviceTable';

/**
 * The devices as cards, below `md` (plan 17, B-17, S-85): the same facts as the table's row, stacked,
 * so nothing scrolls sideways on a phone, and the same actions in the card's `⋯`. The app's version,
 * language and approval date are in the panel a tap away.
 */
export function DeviceCardList({
  devices,
  pushConfigured,
  openId,
  now,
  handlers,
}: DeviceRowsProps): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <ul aria-label={t('devices.list.title')} className="flex flex-col gap-2" data-device-list>
      {devices.map((device) => (
        <li
          key={device.id}
          id={deviceRowId(device.id)}
          className={cn(
            'flex flex-col gap-2 rounded-lg border border-border p-3',
            device.id === openId && 'bg-accent/50',
          )}
        >
          <DeviceIdentityCell device={device} open={device.id === openId} handlers={handlers} />
          <div className="flex flex-wrap items-center gap-2 text-ui-sm">
            <DeviceStatusChip device={device} now={now} />
            <PushChip diagnosis={pushDiagnosis(device, pushConfigured)} />
            <LastSeen device={device} now={now} />
          </div>
          <DeviceRowActions device={device} handlers={handlers} />
        </li>
      ))}
    </ul>
  );
}
