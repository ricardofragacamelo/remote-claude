import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { deviceKeys } from '../lib/device-keys';
import { LIST_POLL_MS } from '../lib/device-polling';
import { fetchDevices } from '../services/device.service';
import type { Device } from '../types/device';

/** The list, as the screen draws it: the four states, and the way to try again. */
export interface DeviceList {
  readonly isLoading: boolean;

  /** Why the list could not be read. The rows go with it: a stale list would say it is still true. */
  readonly error: AppError | null;

  readonly devices: readonly Device[];

  /** Whether this server can push at all — the one cause of a silent phone no phone can fix. */
  readonly pushConfigured: boolean;
  reload(): void;
}

/**
 * The devices of the signed-in person, held in the query cache (plan 17, B-17) — so an approval in
 * the dialog and the row behind it are the same datum, never two copies that disagree.
 *
 * Read again on its own every ten seconds while the screen is on and the browser tab is visible —
 * never while it is hidden — and at once when the tab comes back (plan 17, D-11, S-103): a phone
 * registered with the screen open shows up without a reload.
 *
 * The hook is the only layer that knows both sides: React above, the service below. The component
 * never learns that HTTP exists — see docs/architecture/web/01-architecture.md.
 */
export function useDeviceList(): DeviceList {
  const query = useQuery<Awaited<ReturnType<typeof fetchDevices>>, AppError>({
    queryKey: deviceKeys.list(),
    queryFn: fetchDevices,
    refetchOnWindowFocus: true,
    refetchInterval: LIST_POLL_MS,
    refetchIntervalInBackground: false,
  });

  return {
    // A retry after a failure is loading again, not the failure still on screen.
    isLoading: query.isPending || (query.isError && query.isFetching),
    error: query.isError && !query.isFetching ? query.error : null,
    devices: query.isError ? [] : (query.data?.devices ?? []),
    pushConfigured: query.data?.pushConfigured ?? true,
    reload: () => {
      void query.refetch();
    },
  };
}
