import { useTranslation } from 'react-i18next';

import { LOCALE_KEYS, PLATFORM_KEYS } from '../lib/device-labels';
import { instantOf } from '../lib/device-time';
import type { Device } from '../types/device';

/** One fact of the identity: the label and its value, or nothing when it does not apply. */
interface Fact {
  readonly labelKey: string;
  readonly value: string | null;
}

/**
 * Who the device is (plan 17, B-18): the name the app reports — always visible, since it tells two
 * phones with the same label apart —, what it is, its verification code, and the dates of its life.
 */
export function DeviceIdentity({ device }: { readonly device: Device }): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const at = (iso: string | null): string | null =>
    iso === null ? null : instantOf(iso, i18n.language);
  const facts: readonly Fact[] = [
    { labelKey: 'devices.detail.reportedName', value: device.reportedName },
    { labelKey: 'devices.detail.model', value: device.model ?? t('devices.detail.unknown') },
    {
      labelKey: 'devices.detail.os',
      value: device.osVersion ?? t(PLATFORM_KEYS[device.platform]),
    },
    { labelKey: 'devices.detail.appVersion', value: device.appVersion },
    { labelKey: 'devices.detail.locale', value: t(LOCALE_KEYS[device.locale]) },
    { labelKey: 'devices.detail.code', value: device.verificationCode },
    { labelKey: 'devices.detail.registeredAt', value: at(device.registeredAt) },
    { labelKey: 'devices.detail.pendingExpiresAt', value: at(device.pendingExpiresAt) },
    { labelKey: 'devices.detail.approvedAt', value: at(device.approvedAt) },
    { labelKey: 'devices.detail.revokedAt', value: at(device.revokedAt) },
  ];

  return (
    <section className="flex flex-col gap-1.5" aria-labelledby="device-identity-heading">
      <h3 id="device-identity-heading" className="text-ui font-ui-strong">
        {t('devices.detail.identity')}
      </h3>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-ui-sm">
        {facts
          .filter((fact) => fact.value !== null)
          .map((fact) => (
            <div key={fact.labelKey} className="contents">
              <dt className="text-muted-foreground">{t(fact.labelKey)}</dt>
              <dd className="min-w-0 break-words">{fact.value}</dd>
            </div>
          ))}
      </dl>
    </section>
  );
}
