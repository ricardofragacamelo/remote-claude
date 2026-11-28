import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

import { usePendingDevices } from '@/features/devices/hooks/usePendingDevices';
import { DAY, aDevice, anApprovedDevice, devicesBackend } from '../../../../support/devices';
import { providers } from '../../../../support/render';

describe('usePendingDevices — plan 17, B-22', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('is the pending devices only, the soonest to expire first, one with no deadline last', async () => {
    const later = aDevice({
      id: 'later',
      pendingExpiresAt: new Date(Date.now() + 5 * DAY).toISOString(),
    });
    const sooner = aDevice({
      id: 'sooner',
      pendingExpiresAt: new Date(Date.now() + DAY).toISOString(),
    });
    const never = aDevice({ id: 'never', pendingExpiresAt: null });
    const alsoNever = aDevice({ id: 'alsoNever', pendingExpiresAt: null });
    devicesBackend({ devices: [never, later, anApprovedDevice({ id: 'ok' }), sooner, alsoNever] });

    const { result } = renderHook(() => usePendingDevices(), { wrapper: providers() });

    await waitFor(() => {
      expect(result.current.map((device) => device.id)).toEqual([
        'sooner',
        'later',
        'never',
        'alsoNever',
      ]);
    });
  });

  it('is nothing while the list cannot be read', async () => {
    const get = devicesBackend({ list: () => Promise.resolve({ unexpected: true }) });

    const { result } = renderHook(() => usePendingDevices(), { wrapper: providers() });

    await waitFor(() => {
      expect(get).toHaveBeenCalledWith('/devices');
    });
    expect(result.current).toEqual([]);
  });
});
