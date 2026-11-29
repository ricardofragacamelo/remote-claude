import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

import { useBudgetUnit, useBudgetZone } from '@/features/usage/hooks/useBudgets';
import { api } from '@/shared/api/api';
import { providers } from '../../../../support/render';
import { anEngineDto } from '../../../../support/engines';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the unit and the zone of a budget — plan 16, B-23', () => {
  it('is in dollars and in the browser zone before anything is read', () => {
    vi.spyOn(api, 'get').mockImplementation(() => new Promise(() => undefined));

    const unit = renderHook(() => useBudgetUnit(), { wrapper: providers() });
    const zone = renderHook(() => useBudgetZone(), { wrapper: providers() });

    expect(unit.result.current).toBe('usd');
    expect(zone.result.current).toBe(Intl.DateTimeFormat().resolvedOptions().timeZone);
  });

  it('is in tokens when no engine that is on reports a cost, in the zone of the settings', async () => {
    vi.spyOn(api, 'get').mockImplementation((path: string) =>
      Promise.resolve(
        path === '/engines'
          ? {
              defaultEngine: 'claude',
              engines: [
                anEngineDto({
                  capabilities: { ...(anEngineDto()['capabilities'] as object), cost: 'none' },
                }),
              ],
            }
          : { timeZone: 'Asia/Tokyo', rate: null },
      ),
    );

    const unit = renderHook(() => useBudgetUnit(), { wrapper: providers() });
    const zone = renderHook(() => useBudgetZone(), { wrapper: providers() });

    await waitFor(() => {
      expect(unit.result.current).toBe('tokens');
    });
    await waitFor(() => {
      expect(zone.result.current).toBe('Asia/Tokyo');
    });
  });
});
