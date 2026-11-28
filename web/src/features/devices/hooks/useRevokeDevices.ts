import { useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { readDevicesAgain } from '../lib/device-cache';
import { summarize } from '../lib/revocation-summary';
import type { RevocationSummary } from '../lib/revocation-summary';
import { REVOCATION_BATCH_LIMIT, revokeDevices } from '../services/device.service';
import type { Device, DeviceRevocation } from '../types/device';
import { useSingleFlight } from './useSingleFlight';

/** Revoking — or refusing — devices, as the confirmation drives it. */
export interface Revocations {
  readonly inFlight: boolean;

  /** Why the whole request was refused before revoking anything — the dialog stays, saying so. */
  readonly error: AppError | null;

  /**
   * Revokes `devices`, per item, and answers what happened to each — `null` when nothing was
   * revoked because the request itself failed. A second call while one runs asks nothing.
   */
  revoke(devices: readonly Device[]): Promise<RevocationSummary | null>;

  /** Forgets the last refusal — the confirmation closed. */
  dismiss(): void;
}

/** The ids, in requests of at most the server's ceiling (plan 17, D-07). */
function chunksOf(ids: readonly string[]): readonly (readonly string[])[] {
  const chunks: string[][] = [];

  for (let at = 0; at < ids.length; at += REVOCATION_BATCH_LIMIT) {
    chunks.push(ids.slice(at, at + REVOCATION_BATCH_LIMIT));
  }

  return chunks;
}

/** What a request that failed whole says of each id it carried: not revoked, and why. */
function failedAll(ids: readonly string[], error: AppError): readonly DeviceRevocation[] {
  return ids.map((deviceId) => ({
    deviceId,
    outcome: 'failed',
    error: { code: error.code, messageKey: error.messageKey, params: error.params },
  }));
}

/**
 * Revokes devices — one or many, by the same per-item request (plan 17, B-20, D-07) — and reads the
 * list again, after dropping any read that left before (S-105). More than fifty go in several
 * requests, one after the other; a request that fails after an earlier one revoked its devices does
 * not hide them: its own devices are reported as not revoked, with the reason (S-96).
 */
export function useRevokeDevices(): Revocations {
  const queryClient = useQueryClient();
  const flight = useSingleFlight(async (devices: readonly Device[]) => {
    const results: DeviceRevocation[] = [];

    try {
      for (const chunk of chunksOf(devices.map((device) => device.id))) {
        results.push(...(await revokedOrFailed(chunk, results.length > 0)));
      }
    } finally {
      readDevicesAgain(queryClient);
    }

    return summarize(results, devices);
  });

  return {
    inFlight: flight.inFlight,
    error: flight.error,
    revoke: flight.run,
    dismiss: flight.reset,
  };
}

/**
 * One request of the batch: its results — or, when it failed whole after an earlier one revoked its
 * devices, each of its own devices as not revoked, with the reason. A first request that fails whole
 * is the failure of the batch: nothing was revoked.
 */
async function revokedOrFailed(
  chunk: readonly string[],
  afterOthers: boolean,
): Promise<readonly DeviceRevocation[]> {
  try {
    return await revokeDevices(chunk);
  } catch (failure) {
    if (!afterOthers) {
      throw failure;
    }
    return failedAll(chunk, failure as AppError);
  }
}
