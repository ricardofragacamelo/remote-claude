import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useApproveDevice } from '@/features/devices/hooks/useApproveDevice';
import { api } from '@/shared/api/api';
import { anApprovedDevice, anError } from '../../../../support/devices';
import { providers } from '../../../../support/render';

describe('useApproveDevice — plan 17, B-19', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks once for two calls in the same tick — S-93', async () => {
    const post = vi.spyOn(api, 'post').mockResolvedValue(anApprovedDevice());
    const approved = vi.fn();
    const { result } = renderHook(() => useApproveDevice(), { wrapper: providers() });

    act(() => {
      result.current.approve('dev_1', approved);
      result.current.approve('dev_1', approved);
    });

    await waitFor(() => {
      expect(approved).toHaveBeenCalledTimes(1);
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(result.current.inFlight).toBe(false);
  });

  it.each([0, -5, '300'])(
    'assumes five minutes when the refusal says %o',
    async (maxAgeSeconds) => {
      vi.spyOn(api, 'post').mockRejectedValue(
        anError('STEP_UP_REQUIRED', 'devices.error.stepUpRequired', { maxAgeSeconds }),
      );
      const { result } = renderHook(() => useApproveDevice(), { wrapper: providers() });

      act(() => {
        result.current.approve('dev_1', () => undefined);
      });

      await waitFor(() => {
        expect(result.current.failure).toEqual({ kind: 'stepUp', maxAgeSeconds: 300 });
      });
    },
  );

  it('forgets a failure when the dialog closes', async () => {
    vi.spyOn(api, 'post').mockRejectedValue(anError('FORBIDDEN', 'common.error.forbidden'));
    const { result } = renderHook(() => useApproveDevice(), { wrapper: providers() });

    act(() => {
      result.current.approve('dev_1', () => undefined);
    });
    await waitFor(() => {
      expect(result.current.failure?.kind).toBe('error');
    });

    act(() => {
      result.current.dismiss('dev_1');
    });
    expect(result.current.failure).toBeNull();
  });
});
