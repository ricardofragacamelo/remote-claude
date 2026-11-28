import { useQuery, useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { deviceKeys } from '../lib/device-keys';
import { fetchDevice } from '../services/device.service';
import type { Device, DeviceRoster } from '../types/device';

/** One device, as its panel draws it. */
export interface DeviceDetail {
  readonly isLoading: boolean;

  /** The server has no such device of this person's — gone, expired, or never theirs (S-79). */
  readonly notFound: boolean;

  /** Any other reason it could not be read. */
  readonly error: AppError | null;
  readonly device: Device | null;
  reload(): void;
}

/**
 * The device whose panel is open (plan 17, B-18): read from the server by its id, so a link to a
 * device the list no longer has — a pending one past its deadline — says "not found" rather than an
 * empty panel. The list's copy stands in while the read is in flight, so opening a row never flashes
 * a skeleton.
 */
export function useDevice(deviceId: string): DeviceDetail {
  const queryClient = useQueryClient();
  const query = useQuery<Device, AppError>({
    queryKey: deviceKeys.detail(deviceId),
    queryFn: () => fetchDevice(deviceId),
    placeholderData: () =>
      queryClient
        .getQueryData<DeviceRoster>(deviceKeys.list())
        ?.devices.find((device) => device.id === deviceId),
    refetchOnWindowFocus: false,
  });
  const failed = query.isError && !query.isFetching;
  const notFound = failed && query.error.code === 'NOT_FOUND';

  return {
    isLoading: query.isPending || (query.isError && query.isFetching),
    notFound,
    error: failed && !notFound ? query.error : null,
    device: query.isError ? null : (query.data ?? null),
    reload: () => {
      void query.refetch();
    },
  };
}
