import { BellRing } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';

import { LearnMore } from '@/shared/components/LearnMore';
import { Button } from '@/shared/components/ui/button';
import { useClock } from '@/shared/hooks/useClock';
import type { TestPushState } from '../hooks/useTestPush';
import { DEVICE_HELP } from '../lib/device-help';
import { outcomeKeys } from '../lib/test-push-outcome';
import type { TestPushOutcome } from '../lib/test-push-outcome';

export interface DeviceTestPushProps {
  readonly state: TestPushState;
  onSend(): void;
}

/**
 * "Send a test notification" (plan 17, B-21, D-06): the button, and what came of the last one, with
 * its cause and what to do next (S-98). After a send, the button says how long until the server takes
 * the next — thirty seconds, or what a `429` asked (S-99).
 */
export function DeviceTestPush({ state, onSend }: DeviceTestPushProps): React.JSX.Element {
  const { t } = useTranslation();
  const now = useClock(state.readyAt !== null);
  // The clock was read before the answer came: capped, it never says more than the server asked.
  const wait =
    state.readyAt === null ? 0 : Math.min(state.wait, Math.ceil((state.readyAt - now) / 1_000));

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="outline"
        className="self-start"
        disabled={state.sending || wait > 0}
        onClick={onSend}
      >
        <BellRing className="size-4" aria-hidden />
        {labelOf(state.sending, wait, t)}
      </Button>
      {state.outcome !== null && <Outcome outcome={state.outcome} />}
    </div>
  );
}

/** What the button says: sending, how long to wait, or what it does. */
function labelOf(sending: boolean, wait: number, t: TFunction): string {
  if (sending) {
    return t('devices.test.sending');
  }

  return wait > 0 ? t('devices.test.wait', { seconds: wait }) : t('devices.test.send');
}

/** How the last test ended: a delivery is a status; anything else an alert, with "learn more". */
function Outcome({ outcome }: { readonly outcome: TestPushOutcome }): React.JSX.Element {
  const { t } = useTranslation();
  const keys = outcomeKeys(outcome);
  const delivered = outcome.kind === 'delivered';
  const seconds = outcome.kind === 'rateLimited' ? outcome.retryAfterSeconds : 0;

  return (
    <div role={delivered ? 'status' : 'alert'} className="flex flex-col gap-1 text-ui-sm">
      {keys === null ? (
        outcome.kind === 'error' && (
          <p className="text-destructive">{t(outcome.error.messageKey, outcome.error.params)}</p>
        )
      ) : (
        <>
          <p className={delivered ? undefined : 'text-destructive'}>{t(keys.cause, { seconds })}</p>
          <p>{t(keys.next, { seconds })}</p>
        </>
      )}
      {!delivered && <LearnMore section={DEVICE_HELP.push} topic={t('devices.help.pushHeading')} />}
    </div>
  );
}
