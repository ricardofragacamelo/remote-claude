import type { WorkflowRunError } from '@remote-claude/contracts';

/** The words of each channel a step delivers through (plan 37, D-25). */
const CHANNEL_KEYS: Readonly<Record<string, string>> = {
  mail: 'workflow.delivery.mail',
  webhook: 'workflow.delivery.webhook',
};

/** The words of each `outcome` of a `deliveryFailed` (docs/architecture/shared/04 · D-29). */
const OUTCOME_KEYS: Readonly<Record<string, string>> = {
  refused: 'workflow.deliveryOutcome.refused',
  unreachable: 'workflow.deliveryOutcome.unreachable',
  timeout: 'workflow.deliveryOutcome.timeout',
  status: 'workflow.deliveryOutcome.status',
  unknown: 'workflow.deliveryOutcome.unknown',
  refusedByPolicy: 'workflow.deliveryOutcome.refusedByPolicy',
  responseTooLarge: 'workflow.deliveryOutcome.responseTooLarge',
};

/** What a failed delivery says about itself, in keys and params of the catalogues. */
export interface DeliveryFailure {
  readonly channel: string;
  readonly channelKey: string;
  readonly outcomeKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/**
 * The channel and the outcome of a `deliveryFailed` of an `email.send` or a `webhook.call` (S-98) —
 * `null` for any other error, and for the one of a `notify`, which names its channels otherwise. A
 * channel or an outcome this client does not know is said generically, never dropped.
 */
export function deliveryFailureOf(error: WorkflowRunError): DeliveryFailure | null {
  const channel = error.params['channel'];
  if (error.kind !== 'deliveryFailed' || typeof channel !== 'string') {
    return null;
  }
  const outcome = typeof error.params['outcome'] === 'string' ? error.params['outcome'] : '';
  return {
    channel,
    channelKey: CHANNEL_KEYS[channel] ?? 'workflow.delivery.channel',
    outcomeKey: OUTCOME_KEYS[outcome] ?? 'workflow.deliveryOutcome.other',
    params: { status: error.params['status'] ?? '', outcome },
  };
}
