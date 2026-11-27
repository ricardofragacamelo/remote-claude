import { useCallback } from 'react';

import { useAuth } from '@/features/auth';

/**
 * Signs in again for the terminal (plan 12, D-02): the browser leaves for the provider with
 * `max_age`, and comes back to this same screen — where the terminal does **not** open by itself:
 * opening a shell is always a person's click (S-151).
 */
export function useStepUp(): (maxAgeSeconds: number) => void {
  const { reauthenticate } = useAuth();

  return useCallback(
    (maxAgeSeconds: number) => {
      const { pathname, search } = globalThis.location;
      void reauthenticate(`${pathname}${search}`, maxAgeSeconds);
    },
    [reauthenticate],
  );
}
