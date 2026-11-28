import type { QueryClient } from '@tanstack/react-query';

import type { Device, DeviceRoster } from '../types/device';
import { deviceKeys } from './device-keys';

/**
 * Drops a read of the list that is still in flight: it left before the change the person just made,
 * and its answer, landing after, would undo on screen what the server already did (plan 17, B-22,
 * S-105). The next poll reads the list as it is now.
 */
function dropReadsInFlight(queryClient: QueryClient): void {
  void queryClient.cancelQueries({ queryKey: deviceKeys.list() });
}

/**
 * Puts a device the server just answered with where the screen reads it — its row in the list and
 * its open panel — and asks for its history again, which has a new fact in it.
 *
 * The row is replaced in place rather than the list read again: the list is what somebody is reading
 * while they click, and having it reorder under them is how the wrong device gets revoked.
 */
export function rememberDevice(queryClient: QueryClient, changed: Device): void {
  dropReadsInFlight(queryClient);
  queryClient.setQueryData<DeviceRoster>(deviceKeys.list(), (roster) =>
    roster === undefined
      ? roster
      : {
          ...roster,
          devices: roster.devices.map((device) => (device.id === changed.id ? changed : device)),
        },
  );
  queryClient.setQueryData<Device>(deviceKeys.detail(changed.id), changed);
  void queryClient.invalidateQueries({ queryKey: deviceKeys.history(changed.id) });
}

/**
 * Reads again what changed without an answer that carries it — a revocation batch says only what
 * happened to each id, a test notification only that it went: the list, the devices and their
 * histories, after dropping a read that left before the change.
 */
export function readDevicesAgain(queryClient: QueryClient): void {
  dropReadsInFlight(queryClient);
  void queryClient.invalidateQueries({ queryKey: deviceKeys.all });
}
