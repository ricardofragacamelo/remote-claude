import { Smartphone } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { deviceRowActions } from '../lib/device-actions';
import type { DeviceActionHandlers } from '../lib/device-actions';
import { hardwareOf } from '../lib/device-labels';
import type { Device } from '../types/device';
import { DeviceRowMenu } from './DeviceRowMenu';

/** What every row of the list — a table row or a card — is told, and what it can ask for. */
export interface DeviceRowProps {
  readonly device: Device;
  readonly now: number;

  /** The device whose panel is open — its row says so. */
  readonly open: boolean;
  readonly handlers: DeviceActionHandlers;
}

/**
 * The device's name — the button that opens its panel — with the phone's model and system under it.
 * Shared by the table and the cards, so both say the same thing the same way.
 */
export function DeviceIdentityCell({
  device,
  open,
  handlers,
}: Pick<DeviceRowProps, 'device' | 'open' | 'handlers'>): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex min-w-0 items-start gap-2">
      <Smartphone className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="flex min-w-0 flex-col">
        <button
          type="button"
          aria-expanded={open}
          data-device-open
          className="truncate text-left font-ui-strong underline-offset-4 hover:underline"
          onClick={() => {
            handlers.onOpen(device.id);
          }}
        >
          {device.displayName}
        </button>
        <span className="truncate text-ui-xs text-muted-foreground">{hardwareOf(device, t)}</span>
      </div>
    </div>
  );
}

/**
 * The actions of a row: "Approve" on a pending one — it opens the second step, never approves by
 * itself (B-19) — and the `⋯` with everything else the row can do (B-20, B-21). The button says
 * the short word and is named in full; the table hides it where the list is too narrow for it —
 * `approveClassName` —, and the `⋯` and the panel still offer it.
 */
export function DeviceRowActions({
  device,
  handlers,
  approveClassName,
}: Pick<DeviceRowProps, 'device' | 'handlers'> & {
  readonly approveClassName?: string;
}): React.JSX.Element {
  const { t } = useTranslation();

  return (
    <div className="flex items-center justify-end gap-1">
      {device.status === 'pending' && (
        <Button
          aria-label={t('devices.action.approve')}
          className={approveClassName}
          onClick={() => {
            handlers.onApprove(device.id);
          }}
        >
          {t('devices.row.approve')}
        </Button>
      )}
      <DeviceRowMenu name={device.displayName} actions={deviceRowActions(device, handlers)} />
    </div>
  );
}
