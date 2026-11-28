import type { TFunction } from 'i18next';

import type { HelpExtra } from '@/shared/components/HelpPanel';

/**
 * The anchors of the parts of the devices help besides the three fixed ones — what a "learn more"
 * beside an error opens (plan 17, B-23, S-110).
 */
export const DEVICE_HELP = {
  approve: 'devices-approve',
  browserOnly: 'devices-browser-only',
  code: 'devices-code',
  revoke: 'devices-revoke',
  expiry: 'devices-expiry',
  inactive: 'devices-inactive',
  push: 'devices-push',
  recorded: 'devices-recorded',
} as const;

/** Each part: its anchor, its heading's key and its body's key — literals, for the orphan check. */
const PARTS: readonly (readonly [string, string, string])[] = [
  [DEVICE_HELP.approve, 'devices.help.approveHeading', 'devices.help.approveBody'],
  [DEVICE_HELP.browserOnly, 'devices.help.browserOnlyHeading', 'devices.help.browserOnlyBody'],
  [DEVICE_HELP.code, 'devices.help.codeHeading', 'devices.help.codeBody'],
  [DEVICE_HELP.revoke, 'devices.help.revokeHeading', 'devices.help.revokeBody'],
  [DEVICE_HELP.expiry, 'devices.help.expiryHeading', 'devices.help.expiryBody'],
  [DEVICE_HELP.inactive, 'devices.help.inactiveHeading', 'devices.help.inactiveBody'],
  [DEVICE_HELP.push, 'devices.help.pushHeading', 'devices.help.pushBody'],
  [DEVICE_HELP.recorded, 'devices.help.recordedHeading', 'devices.help.recordedBody'],
];

/**
 * The help of the devices screen, written for somebody who never saw the product (plan 17, B-23,
 * S-106): what a device is and why it is approved — the sign-in proves who, the approval proves from
 * where —, why only from a browser, what the code is and is not, what revoking does and does not,
 * why a pending one is gone in seven days, an inactive device, why a notification may not arrive, and
 * what is recorded — and what is not.
 */
export function devicesScreenHelp(t: TFunction): HelpExtra[] {
  return PARTS.map(([id, heading, body]) => ({ id, heading: t(heading), body: t(body) }));
}
