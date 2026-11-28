import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useTestPush } from '@/features/devices/hooks/useTestPush';
import { api } from '@/shared/api/api';
import { anError } from '../../../../support/devices';
import { providers } from '../../../../support/render';

describe('useTestPush — plan 17, B-21', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is idle for a device never tested', () => {
    const { result } = renderHook(() => useTestPush(), { wrapper: providers() });

    expect(result.current.stateOf('dev_1')).toEqual({
      sending: false,
      outcome: null,
      readyAt: null,
      wait: 0,
    });
  });

  it('sends once for two presses, and keeps each device’s answer apart', async () => {
    const post = vi
      .spyOn(api, 'post')
      .mockResolvedValueOnce({ outcome: 'delivered', at: new Date().toISOString() })
      .mockRejectedValueOnce(anError('SERVICE_UNAVAILABLE', 'devices.error.pushNotConfigured'));
    const { result } = renderHook(() => useTestPush(), { wrapper: providers() });

    act(() => {
      result.current.send('dev_1');
      result.current.send('dev_1');
    });
    expect(result.current.stateOf('dev_1').sending).toBe(true);
    await waitFor(() => {
      expect(result.current.stateOf('dev_1').outcome).toEqual({ kind: 'delivered' });
    });
    expect(result.current.stateOf('dev_1').wait).toBe(30);
    expect(result.current.stateOf('dev_1').readyAt).toBeGreaterThan(Date.now());

    act(() => {
      result.current.send('dev_2');
    });
    await waitFor(() => {
      expect(result.current.stateOf('dev_2').outcome).toEqual({ kind: 'notConfigured' });
    });
    expect(result.current.stateOf('dev_2').readyAt).toBeNull();
    expect(post).toHaveBeenCalledTimes(2);
  });
});
