import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useRevokeDevices } from '@/features/devices/hooks/useRevokeDevices';
import { api } from '@/shared/api/api';
import { anApprovedDevice, anError } from '../../../../support/devices';
import { providers } from '../../../../support/render';

/** `count` approved devices, `d0`, `d1`, … */
function devices(count: number) {
  return Array.from({ length: count }, (_, at) =>
    anApprovedDevice({ id: `d${at}`, displayName: `Phone ${at}` }),
  );
}

/** The batch answering every id it was given as revoked. */
function revokesAll(): ReturnType<typeof vi.spyOn> {
  return vi.spyOn(api, 'post').mockImplementation((_path: string, body: unknown) =>
    Promise.resolve({
      results: (body as { deviceIds: string[] }).deviceIds.map((deviceId) => ({
        deviceId,
        outcome: 'revoked',
      })),
    }),
  );
}

describe('useRevokeDevices — plan 17, B-20, D-07', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('sends more than fifty in requests of at most fifty, one after the other', async () => {
    const post = revokesAll();
    const { result } = renderHook(() => useRevokeDevices(), { wrapper: providers() });

    let summary: Awaited<ReturnType<typeof result.current.revoke>> = null;
    await act(async () => {
      summary = await result.current.revoke(devices(51));
    });

    expect(post).toHaveBeenCalledTimes(2);
    expect((post.mock.calls[0]?.[1] as { deviceIds: string[] }).deviceIds).toHaveLength(50);
    expect(post.mock.calls[1]?.[1]).toEqual({ deviceIds: ['d50'] });
    expect(summary).toEqual({ revoked: 51, failed: [] });
    expect(result.current.inFlight).toBe(false);
  });

  it('reports the devices of a later request that failed whole, keeping the ones revoked before — S-96', async () => {
    let calls = 0;
    vi.spyOn(api, 'post').mockImplementation((_path: string, body: unknown) => {
      calls += 1;
      return calls === 1
        ? Promise.resolve({
            results: (body as { deviceIds: string[] }).deviceIds.map((deviceId) => ({
              deviceId,
              outcome: 'revoked',
            })),
          })
        : Promise.reject(anError('NETWORK_UNREACHABLE', 'common.error.offline'));
    });
    const { result } = renderHook(() => useRevokeDevices(), { wrapper: providers() });

    let summary: Awaited<ReturnType<typeof result.current.revoke>> = null;
    await act(async () => {
      summary = await result.current.revoke(devices(52));
    });

    expect(summary).toEqual({
      revoked: 50,
      failed: [
        { deviceId: 'd50', name: 'Phone 50', messageKey: 'common.error.offline', params: {} },
        { deviceId: 'd51', name: 'Phone 51', messageKey: 'common.error.offline', params: {} },
      ],
    });
    expect(result.current.error).toBeNull();
  });

  it('answers nothing, and keeps the reason, when the first request fails whole', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(anError('INVALID_INPUT', 'common.error.invalidInput'));
    const { result } = renderHook(() => useRevokeDevices(), { wrapper: providers() });

    let summary: Awaited<ReturnType<typeof result.current.revoke>> = null;
    await act(async () => {
      summary = await result.current.revoke(devices(1));
    });

    expect(summary).toBeNull();
    expect(result.current.error?.code).toBe('INVALID_INPUT');

    act(() => {
      result.current.dismiss();
    });
    expect(result.current.error).toBeNull();
  });

  it('asks nothing for a second call while one runs', async () => {
    const post = revokesAll();
    const { result } = renderHook(() => useRevokeDevices(), { wrapper: providers() });

    let second: Awaited<ReturnType<typeof result.current.revoke>> = null;
    await act(async () => {
      const first = result.current.revoke(devices(1));
      second = await result.current.revoke(devices(1));
      await first;
    });

    expect(second).toBeNull();
    expect(post).toHaveBeenCalledTimes(1);
  });
});
