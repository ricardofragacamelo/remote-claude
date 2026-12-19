import { useRef, useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';

import type { AppError } from '@/shared/api/errors';
import { useCooldown } from '@/shared/hooks/useCooldown';
import { answeredWith, cooldownLabel } from '@/shared/lib/cooldown';
import type { CooldownKeys } from '@/shared/lib/cooldown';
import { deliveryKeys } from '../lib/delivery-keys';
import { testMailFailureOf, waitAfter } from '../lib/test-mail-outcome';
import type { TestMailOutcome } from '../lib/test-mail-outcome';
import { sendTestMail } from '../services/delivery.service';

/** Where the test mail stands. */
export interface TestMail {
  readonly sending: boolean;
  /** How the last one ended — `null` before any. */
  readonly outcome: TestMailOutcome | null;
  /** How many seconds are left before the server takes the next one — `0` when it would now. */
  readonly wait: number;
  /** What the button says: sending, the wait, or what it does. */
  readonly label: string;
  /** Sends one. A second press while one is on its way asks nothing. */
  send(): void;
}

/** What the button says. */
const LABELS: CooldownKeys = {
  sending: 'mail.settings.testSending',
  wait: 'mail.settings.testWait',
  ready: 'mail.settings.testSend',
};

/** Where the test stands: before any, while one flies, or once the server answered. */
interface Flight {
  readonly sending: boolean;
  readonly outcome: TestMailOutcome | null;
  /** When the server takes the next one (epoch ms) — `null` when it would now. */
  readonly readyAt: number | null;
  /** How many seconds there were to wait when the answer came. */
  readonly wait: number;
}

/**
 * "Send a test email" (plan 37, B-15, S-94): the answer of the last one, and how long until the
 * server takes the next — thirty seconds after a mail it took, the `Retry-After` of a `429`. The
 * status is read again after any answer: the date of the last test changed, or the reason it failed.
 */
export function useTestMail(): TestMail {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const flying = useRef(false);
  const [state, setState] = useState<Flight>({
    sending: false,
    outcome: null,
    readyAt: null,
    wait: 0,
  });
  const wait = useCooldown(state.readyAt, state.wait);

  const send = (): void => {
    if (flying.current) {
      return;
    }
    flying.current = true;
    setState({ sending: true, outcome: null, readyAt: null, wait: 0 });
    void sendTestMail()
      .then((): TestMailOutcome => ({ kind: 'sent' }))
      .catch((error: AppError) => testMailFailureOf(error))
      .then((outcome) => {
        flying.current = false;
        setState(answeredWith(outcome, waitAfter(outcome)));
        void queryClient.invalidateQueries({ queryKey: deliveryKeys.mail() });
      });
  };

  return {
    sending: state.sending,
    outcome: state.outcome,
    wait,
    label: cooldownLabel(t, LABELS, state.sending, wait),
    send,
  };
}
