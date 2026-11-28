import { afterEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';

import { useStepUp } from '@/features/auth';
import * as authService from '@/features/auth/services/auth.service';
import { navigation } from '@/shared/lib/navigation';

describe('useStepUp — plan 12, D-02; plan 17, D-12', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('leaves for the provider with max_age, coming back to this page by default', async () => {
    vi.spyOn(authService, 'renewSession').mockImplementation(() => new Promise(() => undefined));
    const begin = vi.spyOn(authService, 'beginLogin').mockResolvedValue('https://idp/authorize');
    const assign = vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);
    const { result } = renderHook(() => useStepUp());

    result.current(300);

    const here = `${globalThis.location.pathname}${globalThis.location.search}`;
    await waitFor(() => {
      expect(assign).toHaveBeenCalledWith('https://idp/authorize');
    });
    expect(begin).toHaveBeenCalledWith(here, sessionStorage, fetch, 300);
  });

  it('comes back to the address it is given — the router’s, with the dialog open again', async () => {
    vi.spyOn(authService, 'renewSession').mockImplementation(() => new Promise(() => undefined));
    const begin = vi.spyOn(authService, 'beginLogin').mockResolvedValue('https://idp/authorize');
    vi.spyOn(navigation, 'assign').mockImplementation(() => undefined);
    const { result } = renderHook(() => useStepUp());

    result.current(120, '/devices?device=dev_1&approve=true');

    await waitFor(() => {
      expect(begin).toHaveBeenCalledWith(
        '/devices?device=dev_1&approve=true',
        sessionStorage,
        fetch,
        120,
      );
    });
  });
});
