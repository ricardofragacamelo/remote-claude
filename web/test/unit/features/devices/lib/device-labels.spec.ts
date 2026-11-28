import { describe, expect, it } from 'vitest';

import { hardwareOf } from '@/features/devices/lib/device-labels';
import { createI18n } from '@/shared/i18n';
import { aDevice } from '../../../../support/devices';

const { t } = createI18n('en');

describe('hardwareOf', () => {
  it('says the model and the system', () => {
    expect(hardwareOf(aDevice(), t)).toBe('Pixel 8 · Android 15');
  });

  it('fills in what the app did not say, from what it did', () => {
    expect(hardwareOf(aDevice({ model: null }), t)).toBe(
      `${t('devices.detail.unknown')} · Android 15`,
    );
    expect(hardwareOf(aDevice({ osVersion: null, platform: 'ios' }), t)).toBe('Pixel 8 · iOS');
  });

  it('falls back to the platform and the app version for an app that said neither', () => {
    expect(hardwareOf(aDevice({ model: null, osVersion: null }), t)).toBe(
      t('devices.row.platform', { platform: 'Android', appVersion: '0.0.2+2' }),
    );
  });
});
