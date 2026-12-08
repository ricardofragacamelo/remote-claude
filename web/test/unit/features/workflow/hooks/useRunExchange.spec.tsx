import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';

import { useRunImport } from '@/features/workflow/hooks/useRunExchange';
import { api } from '@/shared/api/api';

afterEach(() => {
  vi.restoreAllMocks();
});

function wrapper({ children }: { readonly children: ReactNode }) {
  return <QueryClientProvider client={new QueryClient()}>{children}</QueryClientProvider>;
}

describe('the import of runs, as a hook — plan 33, B-19', () => {
  it('tells how much of the file left while it is sent, and nothing once it is done — S-111', async () => {
    const seen: (number | null)[] = [];
    let finish: (value: { status: number; body: unknown }) => void = () => undefined;
    vi.spyOn(api, 'upload').mockImplementation(((
      _path: string,
      _form: FormData,
      options: { onProgress?(l: number, t: number): void },
    ) => {
      options.onProgress?.(50, 100);
      options.onProgress?.(0, 0);
      return new Promise((resolve) => {
        finish = resolve;
      });
    }) as never);
    const { result } = renderHook(() => useRunImport(), { wrapper });

    act(() => {
      result.current.preview.mutate(new File(['PK'], 'run.zip'));
    });
    await waitFor(() => {
      seen.push(result.current.progress);
      expect(result.current.progress).toBe(1);
    });
    act(() => {
      finish({ status: 200, body: { packages: [] } });
    });

    await waitFor(() => {
      expect(result.current.progress).toBeNull();
    });
    expect(result.current.preview.data).toEqual({ packages: [] });
  });
});
