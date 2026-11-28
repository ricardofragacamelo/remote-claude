import { describe, expect, it } from 'vitest';

import { DEVICE_HELP, devicesScreenHelp } from '@/features/devices/lib/device-help';
import { createI18n } from '@/shared/i18n';

describe('devicesScreenHelp — plan 17, B-23, S-106', () => {
  it('has a part for every topic, by its anchor, in order', () => {
    const { t } = createI18n('en');
    const parts = devicesScreenHelp(t);

    expect(parts.map((part) => part.id)).toEqual(Object.values(DEVICE_HELP));
    expect(parts[0]).toEqual({
      id: 'devices-approve',
      heading: t('devices.help.approveHeading'),
      body: t('devices.help.approveBody'),
    });
  });
});
