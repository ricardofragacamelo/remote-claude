import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook } from '@testing-library/react';

import { useRenameDevice } from '@/features/devices/hooks/useRenameDevice';
import { api } from '@/shared/api/api';
import { anApprovedDevice, anError } from '../../../../support/devices';
import { providers } from '../../../../support/render';

describe('useRenameDevice — plan 17, B-21', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('asks once for two calls while one runs, and answers the device renamed', async () => {
    const renamed = anApprovedDevice({ label: 'Work', displayName: 'Work' });
    const patch = vi.spyOn(api, 'patch').mockResolvedValue(renamed);
    const { result } = renderHook(() => useRenameDevice(), { wrapper: providers() });

    let first: unknown;
    let second: unknown;
    await act(async () => {
      const pending = result.current.rename('dev_1', 'Work');
      second = await result.current.rename('dev_1', 'Other');
      first = await pending;
    });

    expect(first).toBe(renamed);
    expect(second).toBeNull();
    expect(patch).toHaveBeenCalledTimes(1);
  });

  it('keeps the refusal until reset', async () => {
    vi.spyOn(api, 'patch').mockRejectedValue(anError('FORBIDDEN', 'common.error.forbidden'));
    const { result } = renderHook(() => useRenameDevice(), { wrapper: providers() });

    await act(async () => {
      expect(await result.current.rename('dev_1', 'Work')).toBeNull();
    });
    expect(result.current.error?.code).toBe('FORBIDDEN');

    act(() => {
      result.current.reset();
    });
    expect(result.current.error).toBeNull();
  });
});
