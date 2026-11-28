import { useTranslation } from 'react-i18next';

import { SelectableTableRow } from '@/shared/components/SelectableTableRow';
import { SelectCell } from '@/shared/components/SelectCell';
import { SelectColumnHeader } from '@/shared/components/SelectColumnHeader';
import { cn } from '@/shared/lib/utils';
import type { DeviceSelectionProps } from '../hooks/useDeviceSelection';
import { deviceRowActions } from '../lib/device-actions';
import { deviceRowId } from '../lib/device-focus';
import { LOCALE_KEYS } from '../lib/device-labels';
import { instantOf } from '../lib/device-time';
import { pushDiagnosis } from '../lib/device-view';
import { isRevocable } from '../lib/revocation-summary';
import type { Device } from '../types/device';
import { DeviceStatusChip } from './DeviceStatusChip';
import { DeviceIdentityCell, DeviceRowActions } from './DeviceRowParts';
import type { DeviceRowProps } from './DeviceRowParts';
import { LastSeen } from './LastSeen';
import { PushChip } from './PushChip';

/** The headers, in the order of the cells — as literals, so the orphan check can see them. */
const COLUMNS = [
  'devices.column.device',
  'devices.column.status',
  'devices.column.lastSeen',
  'devices.column.push',
  'devices.column.app',
  'devices.column.locale',
  'devices.column.approvedAt',
] as const;

export interface DeviceRowsProps extends Pick<DeviceRowProps, 'now' | 'handlers'> {
  readonly devices: readonly Device[];
  readonly pushConfigured: boolean;

  /** The device whose panel is open, if any. */
  readonly openId: string | undefined;
}

/**
 * The dense table of devices, from `md` up (plan 17, B-17): one row per device with its state, its
 * last access, whether a notification would arrive, the app's version and language, and when it was
 * approved. A box per row selects it — Shift for a run, `Ctrl/Cmd+A` in the table for all (B-20) —,
 * and each row has its context menu and its `⋯`, with the same actions. Below `md` the same rows are
 * cards — never a horizontal scroll.
 */
export function DeviceTable({
  devices,
  pushConfigured,
  openId,
  now,
  handlers,
  selected,
  onToggleSelected,
  allSelected,
  onSelectAll,
}: DeviceRowsProps & DeviceSelectionProps): React.JSX.Element {
  const { t, i18n } = useTranslation();

  return (
    <table className="w-full table-fixed text-ui-sm" data-device-list>
      <caption className="sr-only">{t('devices.list.title')}</caption>
      <thead>
        <tr className="border-b border-border text-left text-muted-foreground">
          <SelectColumnHeader
            label={t('devices.select.all')}
            allSelected={allSelected}
            someSelected={selected.size > 0}
            onSelectAll={onSelectAll}
          />
          {COLUMNS.map((column) => (
            <th key={column} scope="col" className="p-2 font-ui">
              {t(column)}
            </th>
          ))}
          <th scope="col" className="w-32 p-2 font-ui">
            <span className="sr-only">{t('devices.column.actions')}</span>
          </th>
        </tr>
      </thead>
      <tbody>
        {devices.map((device) => (
          <SelectableTableRow
            key={device.id}
            id={deviceRowId(device.id)}
            ariaLabel={t('devices.row.menu', { name: device.displayName })}
            actions={deviceRowActions(device, handlers)}
            className={cn(
              'border-b border-border align-top',
              device.id === openId && 'bg-accent/50',
            )}
          >
            {isRevocable(device) ? (
              <SelectCell
                ariaLabel={t('devices.select.one', { name: device.displayName })}
                checked={selected.has(device.id)}
                onToggle={(shiftKey) => {
                  onToggleSelected(device.id, shiftKey);
                }}
              />
            ) : (
              <td className="p-2" />
            )}
            <td className="p-2">
              <DeviceIdentityCell device={device} open={device.id === openId} handlers={handlers} />
            </td>
            <td className="p-2">
              <DeviceStatusChip device={device} now={now} />
            </td>
            <td className="p-2">
              <LastSeen device={device} now={now} />
            </td>
            <td className="p-2">
              <PushChip diagnosis={pushDiagnosis(device, pushConfigured)} />
            </td>
            <td className="p-2 break-words">{device.appVersion}</td>
            <td className="p-2">{t(LOCALE_KEYS[device.locale])}</td>
            <td className="p-2">
              {device.approvedAt === null
                ? t('devices.row.none')
                : instantOf(device.approvedAt, i18n.language)}
            </td>
            <td className="p-2">
              <DeviceRowActions device={device} handlers={handlers} />
            </td>
          </SelectableTableRow>
        ))}
      </tbody>
    </table>
  );
}
