import { useTranslation } from 'react-i18next';

import { PUSH_CAUSE_KEYS, PUSH_NEXT_KEYS } from '../lib/device-labels';
import { agoOf } from '../lib/device-time';
import { pushDiagnosis } from '../lib/device-view';
import type { TestPushState } from '../hooks/useTestPush';
import type { Device } from '../types/device';
import { DeviceTestPush } from './DeviceTestPush';
import { PushChip } from './PushChip';

const DELIVERY_KEYS: Readonly<
  Record<NonNullable<Device['push']['lastDelivery']>['outcome'], string>
> = {
  delivered: 'devices.delivery.delivered',
  tokenRejected: 'devices.delivery.tokenRejected',
  rejected: 'devices.delivery.rejected',
  failed: 'devices.delivery.failed',
};

export interface DevicePushSectionProps {
  readonly device: Device;
  readonly pushConfigured: boolean;
  readonly now: number;

  /** The test notification of this device — offered only for an approved one (D-06). */
  readonly testPush: TestPushState;
  onTestPush(): void;
}

/**
 * Why a notification would or would not reach this phone, and what to do about it (plan 17, B-18,
 * S-88): the case, its cause in a sentence, the next step, and the last delivery — all from what the
 * server says, never a guess made here. An approved device can be sent a test (B-21).
 */
export function DevicePushSection({
  device,
  pushConfigured,
  now,
  testPush,
  onTestPush,
}: DevicePushSectionProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const diagnosis = pushDiagnosis(device, pushConfigured);
  const last = device.push.lastDelivery;

  return (
    <section className="flex flex-col gap-1.5" aria-labelledby="device-push-heading">
      <h3 id="device-push-heading" className="text-ui font-ui-strong">
        {t('devices.detail.push')}
      </h3>
      <PushChip diagnosis={diagnosis} />
      <p className="text-ui-sm">{t(PUSH_CAUSE_KEYS[diagnosis])}</p>
      <p className="text-ui-sm">{t(PUSH_NEXT_KEYS[diagnosis])}</p>
      <p className="text-ui-sm text-muted-foreground">
        {last === null
          ? t('devices.detail.noDelivery')
          : t('devices.detail.lastDelivery', {
              when: agoOf(last.at, now, i18n.language),
              outcome: t(DELIVERY_KEYS[last.outcome]),
            })}
      </p>
      {device.status === 'approved' && <DeviceTestPush state={testPush} onSend={onTestPush} />}
    </section>
  );
}
