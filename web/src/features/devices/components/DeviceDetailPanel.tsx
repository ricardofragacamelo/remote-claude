import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { EmptyState } from '@/shared/components/EmptyState';
import { IconButton } from '@/shared/components/IconButton';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { Button } from '@/shared/components/ui/button';
import { useDevice } from '../hooks/useDevice';
import type { TestPushState } from '../hooks/useTestPush';
import type { Device } from '../types/device';
import { DeviceHistorySection } from './DeviceHistorySection';
import { DeviceIdentity } from './DeviceIdentity';
import { DeviceNameEditor } from './DeviceNameEditor';
import { DevicePushSection } from './DevicePushSection';
import { DeviceStatusChip } from './DeviceStatusChip';

/** What this device may do, by state, in a sentence — as literals, for the orphan check. */
const CAN_KEYS: Readonly<Record<Device['status'], string>> = {
  pending: 'devices.can.pending',
  approved: 'devices.can.approved',
  revoked: 'devices.can.revoked',
};

/** What the panel can ask the screen for, and what the screen keeps for it. */
export interface DevicePanelActions {
  onClose(): void;

  /** Opens the second step of the approval — the panel never approves by itself. */
  onApprove(deviceId: string): void;

  /** Opens the confirmation of revoking — or refusing — it; the panel never revokes by itself. */
  onRevoke(devices: readonly Device[]): void;

  /** Whether its name is being edited — the screen's, so `F2` and a row's menu can start it. */
  readonly renaming: boolean;

  /** The device whose name is now edited — `null` when the edit ended. */
  onRenaming(deviceId: string | null): void;
  testPushOf(deviceId: string): TestPushState;
  onTestPush(deviceId: string): void;
}

export interface DeviceDetailPanelProps {
  readonly deviceId: string;
  readonly pushConfigured: boolean;
  readonly now: number;
  readonly actions: DevicePanelActions;
}

/**
 * One device, whole (plan 17, B-18): who it is — renamed in place (B-21) —, what it can do in its
 * state (S-87), why a notification would or would not reach it and what to do (S-88) — with a test
 * for an approved one —, and its history, which leads to the trail (S-89). Approving opens its second
 * step; revoking and refusing open the confirmation (B-20). A device the server no longer has — a
 * link to a pending one past its deadline — is said to be gone, with the way back to the list (S-79).
 */
export function DeviceDetailPanel({
  deviceId,
  pushConfigured,
  now,
  actions,
}: DeviceDetailPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const detail = useDevice(deviceId);
  const device = detail.isLoading ? null : detail.device;

  return (
    <div className="flex flex-col gap-4">
      <header className="flex items-start justify-between gap-2">
        {device === null ? (
          <h2 className="min-w-0 text-base font-ui-strong break-words">
            {t('devices.detail.label')}
          </h2>
        ) : (
          <DeviceNameEditor
            device={device}
            editing={actions.renaming}
            onEditing={(editing) => {
              actions.onRenaming(editing ? device.id : null);
            }}
          />
        )}
        <IconButton label={t('devices.detail.close')} icon={X} onClick={actions.onClose} />
      </header>

      <LoadStatus
        error={detail.error}
        onRetry={detail.reload}
        isLoading={detail.isLoading}
        loadingLabel={t('devices.detail.loading')}
      />

      {detail.notFound && (
        <EmptyState
          title={t('devices.detail.notFoundTitle')}
          description={t('devices.detail.notFoundDescription')}
          action={
            <Button variant="outline" className="mt-2" onClick={actions.onClose}>
              {t('devices.detail.back')}
            </Button>
          }
        />
      )}

      {device !== null && (
        <>
          <div className="flex flex-col items-start gap-2">
            <DeviceStatusChip device={device} now={now} />
            <DeviceStateActions device={device} actions={actions} />
          </div>

          <section className="flex flex-col gap-1.5" aria-labelledby="device-can-heading">
            <h3 id="device-can-heading" className="text-ui font-ui-strong">
              {t('devices.detail.canDo')}
            </h3>
            <p className="text-ui-sm">{t(CAN_KEYS[device.status])}</p>
          </section>

          <DeviceIdentity device={device} />
          <DevicePushSection
            device={device}
            pushConfigured={pushConfigured}
            now={now}
            testPush={actions.testPushOf(device.id)}
            onTestPush={() => {
              actions.onTestPush(device.id);
            }}
          />
          <DeviceHistorySection deviceId={device.id} />
        </>
      )}
    </div>
  );
}

/**
 * What its state lets the person do here: approve or refuse a pending one, revoke an approved one —
 * each opening its own question. A revoked one is terminal: nothing to do.
 */
function DeviceStateActions({
  device,
  actions,
}: {
  readonly device: Device;
  readonly actions: DevicePanelActions;
}): React.JSX.Element | null {
  const { t } = useTranslation();

  if (device.status === 'revoked') {
    return null;
  }

  return (
    <div className="flex flex-wrap gap-2">
      {device.status === 'pending' && (
        <Button
          onClick={() => {
            actions.onApprove(device.id);
          }}
        >
          {t('devices.action.approve')}
        </Button>
      )}
      <Button
        variant="outline"
        onClick={() => {
          actions.onRevoke([device]);
        }}
      >
        {t(device.status === 'pending' ? 'devices.action.refuse' : 'devices.action.revoke')}
      </Button>
    </div>
  );
}
