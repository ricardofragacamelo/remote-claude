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

/**
 * The data columns, in the order of the cells — the keys as literals, so the orphan check can see
 * them — with each one's width and the width of the list it needs to be shown (plan 17, B-17).
 *
 * The table is `table-fixed`: the name takes what the others leave. A list narrows when the panel of
 * a device opens beside it, or the help does, and then the columns the panel repeats leave it, the
 * least needed first — app, language and the approval date, then the last access, then the
 * notification —, so no column is squeezed under its own text and nothing scrolls sideways. The
 * device and its state never leave. `@xl` and up are the list's own width (a container query), not
 * the window's.
 */
const COLUMNS = [
  { key: 'devices.column.device', cell: '' },
  { key: 'devices.column.status', cell: 'w-32' },
  { key: 'devices.column.lastSeen', cell: 'hidden w-24 @2xl:table-cell' },
  { key: 'devices.column.push', cell: 'hidden w-28 @xl:table-cell' },
  { key: 'devices.column.app', cell: 'hidden w-20 @4xl:table-cell' },
  { key: 'devices.column.locale', cell: 'hidden w-20 @4xl:table-cell' },
  { key: 'devices.column.approvedAt', cell: 'hidden w-28 @4xl:table-cell' },
] as const;

/** The width and visibility of the data column `key`, for its header and its cells alike. */
function cellOf(key: (typeof COLUMNS)[number]['key']): string {
  return COLUMNS.find((column) => column.key === key)?.cell ?? '';
}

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
  // The "Approve" of a pending row needs room beside its `⋯`; with none pending the `⋯` is enough.
  const anyPending = devices.some((device) => device.status === 'pending');

  return (
    <div className="@container">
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
              <th key={column.key} scope="col" className={cn('p-2 font-ui', column.cell)}>
                {t(column.key)}
              </th>
            ))}
            <th scope="col" className={cn('w-12 p-2 font-ui', anyPending && '@xl:w-36')}>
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
                <DeviceIdentityCell
                  device={device}
                  open={device.id === openId}
                  handlers={handlers}
                />
              </td>
              <td className="p-2">
                <DeviceStatusChip device={device} now={now} />
              </td>
              <td className={cn('p-2', cellOf('devices.column.lastSeen'))}>
                <LastSeen device={device} now={now} />
              </td>
              <td className={cn('p-2', cellOf('devices.column.push'))}>
                <PushChip diagnosis={pushDiagnosis(device, pushConfigured)} />
              </td>
              <td className={cn('p-2 break-words', cellOf('devices.column.app'))}>
                {device.appVersion}
              </td>
              <td className={cn('p-2', cellOf('devices.column.locale'))}>
                {t(LOCALE_KEYS[device.locale])}
              </td>
              <td className={cn('p-2', cellOf('devices.column.approvedAt'))}>
                {device.approvedAt === null
                  ? t('devices.row.none')
                  : instantOf(device.approvedAt, i18n.language)}
              </td>
              <td className="p-2">
                <DeviceRowActions
                  device={device}
                  handlers={handlers}
                  approveClassName="hidden @xl:inline-flex"
                />
              </td>
            </SelectableTableRow>
          ))}
        </tbody>
      </table>
    </div>
  );
}
