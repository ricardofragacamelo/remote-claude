import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { useSettingChange } from '@/features/installation-settings/hooks/useSettingChange';
import { installationSettingsKeys } from '@/features/installation-settings/lib/installation-settings-keys';
import type { Setting } from '@/features/installation-settings/types/installation-settings';
import {
  aSetting,
  aView,
  deferred,
  fakeInstallationSettingsApi,
  refusal,
  stored,
} from '../../../../support/installation-settings';

const cost = aSetting({ storedValue: '5', effectiveValue: '5', source: 'database', revision: '3' });

function changeOf(setting: Setting) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const wrapper = ({ children }: { readonly children: ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  );
  return { ...renderHook(() => useSettingChange(setting), { wrapper }), invalidate };
}

describe('changing one variable — S-92…S-97', () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('stores a value with the revision on screen, and reads the list again — S-93', async () => {
    const server = fakeInstallationSettingsApi(aView([cost]));
    const { result, invalidate } = changeOf(cost);

    act(() => {
      result.current.save('7');
    });

    await waitFor(() => {
      expect(result.current.saved).toMatchObject({ storedValue: '7', revision: '4' });
    });
    expect(server.changes()).toEqual([
      { method: 'PUT', key: cost.key, value: '7', ifMatch: '"3"' },
    ]);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: installationSettingsKeys.all() });
    expect(result.current).toMatchObject({ isPending: false, error: null });
  });

  it('restores the environment with the revision on screen, and reads the list again — S-94', async () => {
    const server = fakeInstallationSettingsApi(aView([cost]));
    const { result, invalidate } = changeOf(cost);

    act(() => {
      result.current.restore();
    });

    await waitFor(() => {
      expect(result.current.saved).toMatchObject({ storedValue: null, revision: '0' });
    });
    expect(server.changes()).toEqual([
      { method: 'DELETE', key: cost.key, value: undefined, ifMatch: '"3"' },
    ]);
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('keeps the refusal, and still reads the list again — S-95', async () => {
    fakeInstallationSettingsApi(aView([cost]), {
      put: () =>
        refusal('INSTALLATION_SETTING_CHANGED', 'installationSettings.error.changed', {
          version: '4',
        }),
    });
    const { result, invalidate } = changeOf(cost);

    act(() => {
      result.current.save('7');
    });

    await waitFor(() => {
      expect(result.current.error?.code).toBe('INSTALLATION_SETTING_CHANGED');
    });
    expect(result.current.saved).toBeNull();
    expect(invalidate).toHaveBeenCalledTimes(1);

    act(() => {
      result.current.clear();
    });
    await waitFor(() => {
      expect(result.current.error).toBeNull();
    });
  });

  it('keeps a refused restore too', async () => {
    fakeInstallationSettingsApi(aView([cost]), {
      remove: () => refusal('SERVICE_UNAVAILABLE', 'installationSettings.error.trailUnavailable'),
    });
    const { result } = changeOf(cost);

    act(() => {
      result.current.restore();
    });

    await waitFor(() => {
      expect(result.current.error?.code).toBe('SERVICE_UNAVAILABLE');
    });
  });

  it('asks once while a change is in flight, whatever is pressed again — S-97', async () => {
    const held = deferred<Setting>();
    const server = fakeInstallationSettingsApi(aView([cost]), { put: () => () => held.promise });
    const { result } = changeOf(cost);

    act(() => {
      result.current.save('7');
    });
    await waitFor(() => {
      expect(result.current.isPending).toBe(true);
    });
    act(() => {
      result.current.save('7');
      result.current.restore();
    });

    expect(server.changes()).toHaveLength(1);

    await act(async () => {
      held.resolve(stored(cost, '7'));
      await held.promise;
    });
    await waitFor(() => {
      expect(result.current.isPending).toBe(false);
    });
    expect(server.changes()).toHaveLength(1);
  });

  it('forgets the last answer of the other action when one starts', async () => {
    fakeInstallationSettingsApi(aView([cost]), {
      put: () =>
        refusal('INSTALLATION_SETTING_INVALID', 'installationSettings.error.invalid', {
          rule: 'min',
          min: 1,
        }),
    });
    const { result } = changeOf(cost);

    act(() => {
      result.current.save('0');
    });
    await waitFor(() => {
      expect(result.current.error).not.toBeNull();
    });

    act(() => {
      result.current.restore();
    });
    await waitFor(() => {
      expect(result.current.saved?.revision).toBe('0');
    });
    expect(result.current.error).toBeNull();

    act(() => {
      result.current.save('0');
    });
    await waitFor(() => {
      expect(result.current.error).not.toBeNull();
    });
    expect(result.current.saved).toBeNull();
  });
});
