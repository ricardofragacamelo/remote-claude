import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';

import { useTestMail } from '@/features/delivery/hooks/useTestMail';
import { api } from '@/shared/api/api';
import { providers } from '../../../support/render';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the test mail — plan 37, B-15, S-94', () => {
  it('asks once for two presses while one flies, and holds thirty seconds after the answer', async () => {
    let release: () => void = () => undefined;
    const post = vi.spyOn(api, 'post').mockImplementation(
      () =>
        new Promise((resolve) => {
          release = () => {
            resolve(undefined);
          };
        }) as never,
    );
    const { result } = renderHook(() => useTestMail(), { wrapper: providers() });

    act(() => {
      result.current.send();
      result.current.send();
    });
    expect(post).toHaveBeenCalledTimes(1);
    expect(result.current.sending).toBe(true);

    act(() => {
      release();
    });
    await waitFor(() => {
      expect(result.current.outcome).toEqual({ kind: 'sent' });
    });
    expect(result.current.wait).toBe(30);
    expect(result.current.label).toBe('Again in 30 s');
  });
});
