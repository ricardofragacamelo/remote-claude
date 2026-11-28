import type { TFunction } from 'i18next';

import type { Device } from '../types/device';
import type { PushDiagnosis } from './device-view';

/** Every key the screen resolves from a value, as literals — so the orphan check can see each one in use. */
export const PLATFORM_KEYS: Readonly<Record<Device['platform'], string>> = {
  android: 'devices.platform.android',
  ios: 'devices.platform.ios',
};

export const LOCALE_KEYS: Readonly<Record<Device['locale'], string>> = {
  en: 'devices.locale.en',
  'pt-BR': 'devices.locale.ptBR',
};

export const PUSH_KEYS: Readonly<Record<PushDiagnosis, string>> = {
  ready: 'devices.push.ready',
  noToken: 'devices.push.noToken',
  osDisabled: 'devices.push.osDisabled',
  tokenRejected: 'devices.push.tokenRejected',
  failed: 'devices.push.failed',
  notConfigured: 'devices.push.notConfigured',
};

export const PUSH_CAUSE_KEYS: Readonly<Record<PushDiagnosis, string>> = {
  ready: 'devices.pushCause.ready',
  noToken: 'devices.pushCause.noToken',
  osDisabled: 'devices.pushCause.osDisabled',
  tokenRejected: 'devices.pushCause.tokenRejected',
  failed: 'devices.pushCause.failed',
  notConfigured: 'devices.pushCause.notConfigured',
};

export const PUSH_NEXT_KEYS: Readonly<Record<PushDiagnosis, string>> = {
  ready: 'devices.pushNext.ready',
  noToken: 'devices.pushNext.noToken',
  osDisabled: 'devices.pushNext.osDisabled',
  tokenRejected: 'devices.pushNext.tokenRejected',
  failed: 'devices.pushNext.failed',
  notConfigured: 'devices.pushNext.notConfigured',
};

/**
 * What the phone is, in one line: model and system when the app said them, else the platform and the
 * app's version — an app from before plan 17 reports neither model nor system.
 */
export function hardwareOf(device: Device, t: TFunction): string {
  if (device.model === null && device.osVersion === null) {
    return t('devices.row.platform', {
      platform: t(PLATFORM_KEYS[device.platform]),
      appVersion: device.appVersion,
    });
  }

  return t('devices.row.hardware', {
    model: device.model ?? t('devices.detail.unknown'),
    os: device.osVersion ?? t(PLATFORM_KEYS[device.platform]),
  });
}
