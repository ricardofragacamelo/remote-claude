import { afterEach, describe, expect, it, vi } from 'vitest';

import { api } from '@/shared/api/api';
import {
  approveDevice,
  fetchDevice,
  fetchDeviceHistory,
  fetchDevices,
  renameDevice,
  revokeDevices,
  sendTestPush,
} from '@/features/devices/services/device.service';
import { aDevice, aHistory, anError } from '../../../../support/devices';

const device = aDevice();

afterEach(() => {
  vi.restoreAllMocks();
});

describe('fetchDevices', () => {
  it('asks the one endpoint there is, and keeps whether the server can push', async () => {
    const get = vi
      .spyOn(api, 'get')
      .mockResolvedValue({ devices: [device], pushConfigured: false, extra: 1 });

    expect(await fetchDevices()).toEqual({ devices: [device], pushConfigured: false });
    expect(get).toHaveBeenCalledWith('/devices');
  });

  it('lets the failure through, already translated into an app error by the client', async () => {
    const failure = anError('FORBIDDEN', 'common.error.forbidden');
    vi.spyOn(api, 'get').mockRejectedValue(failure);

    await expect(fetchDevices()).rejects.toBe(failure);
  });

  it('turns an answer that is not the list into the unexpected error, never a crash', async () => {
    vi.spyOn(api, 'get').mockResolvedValue({ folders: [] });

    await expect(fetchDevices()).rejects.toMatchObject({
      code: 'INTERNAL_ERROR',
      messageKey: 'common.error.unexpected',
    });
  });
});

describe('fetchDevice', () => {
  it('reads one device, its id escaped', async () => {
    const get = vi.spyOn(api, 'get').mockResolvedValue(device);

    expect(await fetchDevice('a/b')).toBe(device);
    expect(get).toHaveBeenCalledWith('/devices/a%2Fb');
  });
});

describe('fetchDeviceHistory', () => {
  it('reads the first page without a cursor, and the next ones with it', async () => {
    const page = aHistory();
    const get = vi.spyOn(api, 'get').mockResolvedValue(page);

    expect(await fetchDeviceHistory('dev_1', null)).toBe(page);
    await fetchDeviceHistory('dev_1', 'a b');

    expect(get).toHaveBeenNthCalledWith(1, '/devices/dev_1/history');
    expect(get).toHaveBeenNthCalledWith(2, '/devices/dev_1/history?cursor=a%20b');
  });
});

describe('approveDevice', () => {
  it('posts to the approval of that device', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(device);

    expect(await approveDevice('dev_1')).toBe(device);
    expect(post).toHaveBeenCalledWith('/devices/dev_1/approval', {});
  });
});

describe('revokeDevices', () => {
  it('posts the ids to the batch, and answers its results per item — 200 or 207 alike', async () => {
    const results = [
      { deviceId: 'dev_1', outcome: 'revoked' },
      {
        deviceId: 'dev_9',
        outcome: 'notFound',
        error: { code: 'NOT_FOUND', messageKey: 'common.error.notFound' },
      },
    ];
    const post = vi.spyOn(api, 'post').mockResolvedValue({ results });

    expect(await revokeDevices(['dev_1', 'dev_9'])).toBe(results);
    expect(post).toHaveBeenCalledWith('/devices/revocations', { deviceIds: ['dev_1', 'dev_9'] });
  });
});

describe('renameDevice', () => {
  it('patches the label of that device, and null to go back to its own name', async () => {
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(device);

    expect(await renameDevice('a/b', 'Work phone')).toBe(device);
    await renameDevice('dev_1', null);

    expect(patch).toHaveBeenNthCalledWith(1, '/devices/a%2Fb', { label: 'Work phone' });
    expect(patch).toHaveBeenNthCalledWith(2, '/devices/dev_1', { label: null });
  });
});

describe('sendTestPush', () => {
  it('posts to the test of that device, and answers the delivery', async () => {
    const receipt = { outcome: 'delivered', at: new Date().toISOString() };
    const post = vi.spyOn(api, 'post').mockResolvedValue(receipt);

    expect(await sendTestPush('dev_1')).toBe(receipt);
    expect(post).toHaveBeenCalledWith('/devices/dev_1/test-push', {});
  });
});
