import { useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { rememberDevice } from '../lib/device-cache';
import { renameDevice } from '../services/device.service';
import type { Device } from '../types/device';
import { useSingleFlight } from './useSingleFlight';

/** Renaming a device, as its name field drives it. */
export interface Rename {
  readonly inFlight: boolean;

  /** Why the server refused the last label — `INVALID_INPUT` included (S-101). */
  readonly error: AppError | null;

  /**
   * Gives the device `label` — `null` goes back to the name the app reports — and answers the device
   * as it is now, or `null` when it failed (the reason in `error`). A second call while one runs
   * asks nothing.
   */
  rename(deviceId: string, label: string | null): Promise<Device | null>;

  /** Forgets the last refusal — the field was left. */
  reset(): void;
}

/**
 * Renames a device (plan 17, B-21, D-03) and puts the answer in its row and its panel at once. The
 * row stays where it is, whatever the order: renaming is not a reason to move under the cursor.
 */
export function useRenameDevice(): Rename {
  const queryClient = useQueryClient();
  const flight = useSingleFlight(async (deviceId: string, label: string | null) => {
    const changed = await renameDevice(deviceId, label);
    rememberDevice(queryClient, changed);
    return changed;
  });

  return {
    inFlight: flight.inFlight,
    error: flight.error,
    rename: flight.run,
    reset: flight.reset,
  };
}
