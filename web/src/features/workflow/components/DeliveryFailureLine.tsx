import { Mail, Send, Webhook } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRunError } from '@remote-claude/contracts';

import { deliveryFailureOf } from '../lib/delivery-failure';

/** The icon of each channel — another one gets the generic "sent". */
const CHANNEL_ICONS = { mail: Mail, webhook: Webhook } as const;

/**
 * The channel and the outcome of a failed delivery, under the error (plan 37, B-16, S-98): "Email:
 * the server refused it", "Webhook: the server answered 503". Nothing for any other error.
 */
export function DeliveryFailureLine({
  error,
}: {
  readonly error: WorkflowRunError;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const failure = deliveryFailureOf(error);
  if (failure === null) {
    return null;
  }
  const Icon = CHANNEL_ICONS[failure.channel as keyof typeof CHANNEL_ICONS] ?? Send;
  return (
    <p className="flex items-center gap-1.5" data-testid="delivery-failure">
      <Icon className="size-4 shrink-0 text-destructive" aria-hidden />
      {t('workflow.delivery.via', {
        channel: t(failure.channelKey),
        outcome: t(failure.outcomeKey, failure.params),
      })}
    </p>
  );
}
