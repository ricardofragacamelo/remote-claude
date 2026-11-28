import { useCallback, useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { readDevicesAgain } from '../lib/device-cache';
import { cooldownOf, testPushFailureOf } from '../lib/test-push-outcome';
import type { TestPushOutcome } from '../lib/test-push-outcome';
import { sendTestPush } from '../services/device.service';

/** Where the test notification of one device stands. */
export interface TestPushState {
  readonly sending: boolean;

  /** How the last one ended — `null` before any. */
  readonly outcome: TestPushOutcome | null;

  /** When the server takes the next one (epoch ms) — `null` when it would now. */
  readonly readyAt: number | null;

  /** How many seconds there were to wait when the answer came — never more is shown. */
  readonly wait: number;
}

const IDLE: TestPushState = { sending: false, outcome: null, readyAt: null, wait: 0 };

/** The test notifications of the screen, per device. */
export interface TestPushes {
  stateOf(deviceId: string): TestPushState;

  /** Sends one to `deviceId`. A second press while one is on its way asks nothing. */
  send(deviceId: string): void;
}

/**
 * The test notification of each device (plan 17, B-21, D-06): kept per device for the whole screen,
 * so the row's menu that asked and the panel that shows the answer read the same state, and the
 * button knows how long until the server takes the next one — thirty seconds after a send, the
 * `Retry-After` of a `429` (S-99). The device's last delivery and history change with it: both are
 * read again.
 */
export function useTestPush(): TestPushes {
  const queryClient = useQueryClient();
  const sending = useRef(new Set<string>());
  const [states, setStates] = useState<ReadonlyMap<string, TestPushState>>(new Map());

  const put = useCallback((deviceId: string, state: TestPushState) => {
    setStates((current) => new Map(current).set(deviceId, state));
  }, []);

  const send = useCallback(
    (deviceId: string) => {
      if (sending.current.has(deviceId)) {
        return;
      }

      sending.current.add(deviceId);
      put(deviceId, { sending: true, outcome: null, readyAt: null, wait: 0 });

      void sendTestPush(deviceId)
        .then((): TestPushOutcome => ({ kind: 'delivered' }))
        .catch((error: AppError) => testPushFailureOf(error))
        .then((outcome) => {
          const wait = cooldownOf(outcome);
          put(deviceId, {
            sending: false,
            outcome,
            readyAt: wait > 0 ? Date.now() + wait * 1_000 : null,
            wait,
          });
          sending.current.delete(deviceId);
          readDevicesAgain(queryClient);
        });
    },
    [put, queryClient],
  );

  const stateOf = useCallback((deviceId: string) => states.get(deviceId) ?? IDLE, [states]);

  return { stateOf, send };
}
