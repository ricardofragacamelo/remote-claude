import { useCallback } from 'react';

import { useAuth } from './useAuth';

/**
 * Signs in again, typing the credential: the browser leaves for the provider with `max_age`, and
 * comes back to `returnTo` — this same screen when it is not given.
 *
 * Shared by every screen that asks for a recent sign-in (plan 12, D-02; plan 17, D-12): opening a
 * terminal and approving a device. Coming back never does the thing by itself — opening a shell and
 * approving a phone are always a person's click (12 · S-151, 17 · S-140). The screen that asks
 * passes `returnTo` when the address it wants to come back to is its router's, not the page's.
 */
export function useStepUp(): (maxAgeSeconds: number, returnTo?: string) => void {
  const { reauthenticate } = useAuth();

  return useCallback(
    (maxAgeSeconds: number, returnTo?: string) => {
      const { pathname, search } = globalThis.location;
      void reauthenticate(returnTo ?? `${pathname}${search}`, maxAgeSeconds);
    },
    [reauthenticate],
  );
}
