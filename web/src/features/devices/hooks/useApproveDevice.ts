import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { rememberDevice } from '../lib/device-cache';
import { deviceKeys } from '../lib/device-keys';
import { approveDevice } from '../services/device.service';

/** The step-up window the server is assumed to ask for when its refusal does not say (plan 17, D-12). */
export const DEFAULT_STEP_UP_SECONDS = 300;

/** Why the approval did not happen — each with its own sentence and its own way out. */
export type ApprovalFailure =
  | { readonly kind: 'expired' }
  | { readonly kind: 'stepUp'; readonly maxAgeSeconds: number }
  | { readonly kind: 'error'; readonly error: AppError };

/** The approval, as its dialog drives it. */
export interface Approval {
  readonly inFlight: boolean;
  readonly failure: ApprovalFailure | null;

  /** Approves `deviceId`, then calls `onApproved`. A second call while one is in flight asks nothing. */
  approve(deviceId: string, onApproved: () => void): void;

  /** Forgets the last failure — the dialog closed. An expired one also drops the device's panel copy. */
  dismiss(deviceId: string): void;
}

/** The failure an `AppError` is — the two the dialog explains, or any other, as it came. */
function failureOf(error: AppError): ApprovalFailure {
  if (error.code === 'NOT_FOUND') {
    return { kind: 'expired' };
  }

  if (error.code === 'STEP_UP_REQUIRED') {
    const maxAge = error.params['maxAgeSeconds'];

    return {
      kind: 'stepUp',
      maxAgeSeconds: typeof maxAge === 'number' && maxAge > 0 ? maxAge : DEFAULT_STEP_UP_SECONDS,
    };
  }

  return { kind: 'error', error };
}

/**
 * Approving a device, once (plan 17, B-19): a double click makes one request (S-93) — the guard is
 * a ref, set before the first await, because two clicks in the same tick both see a state that has
 * not re-rendered yet.
 *
 * A pending device that expired while the dialog was open answers `NOT_FOUND`: the list is read
 * again, so it no longer offers what cannot be approved (S-92). An old sign-in answers
 * `STEP_UP_REQUIRED` with the most it may be old, which the dialog turns into "sign in again"
 * (S-140).
 */
export function useApproveDevice(): Approval {
  const queryClient = useQueryClient();
  const running = useRef(false);
  const [inFlight, setInFlight] = useState(false);
  const [failure, setFailure] = useState<ApprovalFailure | null>(null);

  const approve = useCallback(
    (deviceId: string, onApproved: () => void) => {
      if (running.current) {
        return;
      }

      running.current = true;
      setInFlight(true);
      setFailure(null);

      void approveDevice(deviceId)
        .then((changed) => {
          rememberDevice(queryClient, changed);
          onApproved();
        })
        .catch((error: AppError) => {
          const next = failureOf(error);

          if (next.kind === 'expired') {
            void queryClient.invalidateQueries({ queryKey: deviceKeys.list() });
          }

          setFailure(next);
        })
        .finally(() => {
          running.current = false;
          setInFlight(false);
        });
    },
    [queryClient],
  );

  const dismiss = useCallback(
    (deviceId: string) => {
      if (failure?.kind === 'expired') {
        void queryClient.invalidateQueries({ queryKey: deviceKeys.detail(deviceId) });
      }

      setFailure(null);
    },
    [failure, queryClient],
  );

  return { inFlight, failure, approve, dismiss };
}
