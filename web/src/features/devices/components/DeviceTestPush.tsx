import { BellRing } from 'lucide-react';
import { useTranslation } from 'react-i18next';

import { LearnMore } from '@/shared/components/LearnMore';
import { Button } from '@/shared/components/ui/button';
import { useCooldown } from '@/shared/hooks/useCooldown';
import { cooldownLabel } from '@/shared/lib/cooldown';
import type { CooldownKeys } from '@/shared/lib/cooldown';
import type { TestPushState } from '../hooks/useTestPush';
import { DEVICE_HELP } from '../lib/device-help';
import { outcomeKeys } from '../lib/test-push-outcome';
import type { TestPushOutcome } from '../lib/test-push-outcome';

/** What the button says. */
const LABELS: CooldownKeys = {
  sending: 'devices.test.sending',
  wait: 'devices.test.wait',
  ready: 'devices.test.send',
};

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
  const wait = useCooldown(state.readyAt, state.wait);

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="outline"
        className="self-start"
        disabled={state.sending || wait > 0}
        onClick={onSend}
      >
        <BellRing className="size-4" aria-hidden />
        {cooldownLabel(t, LABELS, state.sending, wait)}
      </Button>
      {state.outcome !== null && <Outcome outcome={state.outcome} />}
    </div>
  );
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
