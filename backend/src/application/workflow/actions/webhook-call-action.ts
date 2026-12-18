import { matchWebhook, methodOf, renderJsonBody } from '@domain/workflow';
import type { Clock } from '@domain/shared';
import { deliveryWord } from '../delivery-ledger';
import type { DeliveryAttemptResult, DeliveryLedger } from '../delivery-ledger';
import type { WorkflowTrail } from '../ports/run-engine.port';
import type { ActionContext, ActionHandler, ActionOutcome } from '../ports/workflow-action.port';
import type { DeliveryKey } from '../ports/workflow-deliveries.port';
import { webhooksOf } from '../ports/webhook-allowlist.port';
import type { WebhookAllowlistSource } from '../ports/webhook-allowlist.port';
import type { WebhookCaller, WebhookResult } from '../ports/webhook-caller.port';
import { deliveredEntry, rawText, requiredRaw } from './action-fields';

/** The collaborators of {@link WebhookCallAction}. */
export interface WebhookCallTools {
  readonly caller: WebhookCaller;
  readonly allowlist: WebhookAllowlistSource;
  readonly ledger: DeliveryLedger;
  readonly trail: WorkflowTrail;
  readonly clock: Clock;
}

/** What the trail says of one step: the entry, the status, the size of the answer. */
interface Said {
  entry: string | null;
  status: number | null;
  bytes: number;
}

/**
 * `webhook.call` (plan 37, B-10; proposal §6.5): calls an address of the allowlist the owner may use.
 *
 * 1. **Checked again before it calls** — the allowlist may have shrunk since the activation (S-62): a
 *    `url` no entry of the owner holds fails the step with `deliveryFailed`, `refusedByPolicy`, and
 *    nothing is called. So does a `body` that did not render as JSON (D-40).
 * 2. **Delivered once** per run, batch, step, visit and channel, by the {@link DeliveryLedger}: written
 *    before the call with the `Idempotency-Key` it carries — the same on every attempt, hop, resend
 *    (D-16) and `retry` (S-66); network, time and `5xx` tried again by the shared policy; `4xx`,
 *    `responseTooLarge` and a refusal not.
 * 3. **Said in the trail**, every one: the entry, the status, the size and the outcome — never the
 *    address, a header or a body (S-67).
 *
 * The output is `status`, `ok` and `body` — the whole answer, content a third party wrote (D-12) —, and
 * the `Location` of a redirect that could not be followed (D-11), which is an answer, not a failure.
 * A failure is `deliveryFailed` with `channel: webhook`, the outcome and, for an answer, its `status`.
 */
export class WebhookCallAction implements ActionHandler {
  readonly action = 'webhook.call';

  /** Its delivery is its own record, answer included: after a restart it is acted on again (D-16). */
  readonly redoAfterRestart = true;

  constructor(private readonly tools: WebhookCallTools) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const { run, step } = context;
    const said: Said = { entry: null, status: null, bytes: 0 };
    const url = requiredRaw(step, 'url');
    const match = matchWebhook(url, webhooksOf(this.tools.allowlist, run.userId));
    const body = bodyOf(context);
    if (match === null || body === false) {
      await this.said(context, said, 0, 'refusedByPolicy');
      return failure('refusedByPolicy');
    }
    said.entry = match.target.label;
    const key: DeliveryKey = {
      runId: run.id,
      item: context.item,
      step: step.name,
      visit: context.visit,
      channel: 'webhook',
    };
    const outcome = await this.tools.ledger.deliver(
      key,
      () => `${run.id}-${String(context.item ?? 0)}-${step.name}-${String(context.visit)}`,
      async (idempotencyKey) => {
        const result = await this.tools.caller.call({
          userId: run.userId,
          url: match.url.href,
          method: methodOf(step),
          body,
          idempotencyKey,
        });
        heard(said, result);
        return attemptOf(result);
      },
    );
    await this.said(context, said, outcome.attempts, deliveryWord(outcome));
    if (outcome.kind === 'delivered') {
      return { kind: 'succeeded', output: outcome.answer ?? {} };
    }
    return failure(outcome.outcome, outcome.params);
  }

  /** The call in the trail — the entry and the status, never the address, a header or a body. */
  private async said(
    context: ActionContext,
    said: Said,
    attempts: number,
    outcome: string,
  ): Promise<void> {
    await this.tools.trail.record(
      deliveredEntry(
        context,
        {
          channel: 'webhook',
          entry: said.entry,
          status: said.status,
          bytes: said.bytes,
          attempts,
          outcome,
        },
        this.tools.clock.now(),
      ),
    );
  }
}

/**
 * The request body: `null` without one, `false` when it did not render as JSON — which a template the
 * validation passed never does (D-40).
 *
 * @throws {import('@domain/workflow').TemplateValueMissingError} a path the run does not have
 */
function bodyOf(context: ActionContext): string | null | false {
  const template = rawText(context.step, 'body');
  if (template === null) {
    return null;
  }
  const body = renderJsonBody(template, context.scope);
  try {
    JSON.parse(body);
    return body;
  } catch {
    // Not swallowed: the step fails with `refusedByPolicy`, and nothing is called.
    return false;
  }
}

/** What the trail learns of an attempt: the entry it reached, the status and the size. */
function heard(said: Said, result: WebhookResult): void {
  said.entry = result.entry ?? said.entry;
  if (result.kind === 'answered') {
    said.status = result.status;
    said.bytes = result.bytes;
  }
}

/**
 * An attempt as the ledger weighs it: `2xx` and a redirect that stopped are taken — the step's
 * output (D-11, D-12) —; a `5xx`, no connection and a time-out may pass on another attempt; a `4xx`,
 * a refusal and an answer too large never do.
 */
export function attemptOf(result: WebhookResult): DeliveryAttemptResult {
  if (result.kind === 'failed') {
    const retryable = result.outcome === 'unreachable' || result.outcome === 'timeout';
    return { outcome: result.outcome, retryable };
  }
  const { status, body, location } = result;
  if (status < 300) {
    return { outcome: 'accepted', answer: { status, ok: true, body } };
  }
  if (status < 400) {
    return { outcome: 'accepted', answer: { status, ok: false, body, location } };
  }
  return { outcome: 'status', retryable: status >= 500, params: { status } };
}

/** The step failed to deliver — `deliveryFailed`, the channel, the outcome and the status (D-25). */
function failure(
  outcome: string,
  params: Readonly<Record<string, string | number>> = {},
): ActionOutcome {
  return {
    kind: 'failed',
    error: { kind: 'deliveryFailed', params: { channel: 'webhook', outcome, ...params } },
  };
}
