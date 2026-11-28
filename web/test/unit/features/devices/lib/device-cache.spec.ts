import { describe, expect, it } from 'vitest';
import { QueryClient } from '@tanstack/react-query';

import { rememberDevice } from '@/features/devices/lib/device-cache';
import { deviceKeys } from '@/features/devices/lib/device-keys';
import { aDevice, anApprovedDevice } from '../../../../support/devices';

describe('rememberDevice', () => {
  it('replaces the row in place, and the open device', () => {
    const client = new QueryClient();
    const other = aDevice({ id: 'dev_2' });
    client.setQueryData(deviceKeys.list(), { devices: [aDevice(), other], pushConfigured: true });
    const changed = anApprovedDevice();

    rememberDevice(client, changed);

    expect(client.getQueryData(deviceKeys.list())).toEqual({
      devices: [changed, other],
      pushConfigured: true,
    });
    expect(client.getQueryData(deviceKeys.detail('dev_1'))).toBe(changed);
  });

  it('leaves a list nobody has read yet unread', () => {
    const client = new QueryClient();

    rememberDevice(client, anApprovedDevice());

    expect(client.getQueryData(deviceKeys.list())).toBeUndefined();
  });
});
