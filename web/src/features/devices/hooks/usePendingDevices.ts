import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { deviceKeys } from '../lib/device-keys';
import { BADGE_POLL_MS } from '../lib/device-polling';
import { pendingByExpiry } from '../lib/device-view';
import { fetchDevices } from '../services/device.service';
import type { Device, DeviceRoster } from '../types/device';

/**
 * The devices waiting for approval, wherever the person is (plan 17, B-22, S-104) — what the badge
 * of the navigation, the status bar and the notification centre say. The same list the screen reads,
 * in the same cache, read again every minute while the tab is visible (D-11); a failed read is
 * nothing waiting, never an error of its own: a badge is decorative.
 */
export function usePendingDevices(): readonly Device[] {
  const query = useQuery<DeviceRoster, AppError>({
    queryKey: deviceKeys.list(),
    queryFn: fetchDevices,
    refetchInterval: BADGE_POLL_MS,
    refetchIntervalInBackground: false,
    refetchOnWindowFocus: true,
  });

  return pendingByExpiry(query.data?.devices ?? []);
}
