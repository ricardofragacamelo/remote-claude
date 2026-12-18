/** Why a call came to no answer (plan 37, B-09): the words of `deliveryFailed`'s `outcome`. */
export type WebhookFailure = 'unreachable' | 'timeout' | 'refusedByPolicy' | 'responseTooLarge';

/** One call of a `webhook.call` step, as the caller makes it. */
export interface WebhookRequest {
  /** The owner of the workflow — whose entries the address has to be inside. */
  readonly userId: string;
  readonly url: string;
  readonly method: 'POST' | 'PUT';
  /** JSON, sent as `application/json`; `null` sends no body. */
  readonly body: string | null;
  /** `<run>-<item>-<step>-<visit>`: the same on every attempt, hop and resend (D-11, D-16). */
  readonly idempotencyKey: string;
}

/** What a call came to: an answer of the server, or why there is none. */
export type WebhookResult =
  | {
      readonly kind: 'answered';
      /** The label of the entry the first hop matched. */
      readonly entry: string;
      readonly status: number;
      /** The whole body, as text — up to the ceiling of the installation (D-12). */
      readonly body: string;
      /** The `Location` of a redirect that could not be followed (D-11); `null` otherwise. */
      readonly location: string | null;
      readonly bytes: number;
    }
  | {
      readonly kind: 'failed';
      readonly entry: string | null;
      readonly outcome: WebhookFailure;
    };

/**
 * The calls of `webhook.call` (plan 37, B-09; docs/architecture/backend/03-modules.md): the place of
 * the hardening against SSRF — only an entry of the owner, the name resolved once and the connection
 * made to that address, a redirect followed only into the allowlist, a ceiling of time and of answer.
 * The adapter is `adapter/outbound/webhook/http-webhook.adapter.ts`.
 */
export interface WebhookCaller {
  call(request: WebhookRequest): Promise<WebhookResult>;
}

export const WEBHOOK_CALLER = Symbol('WebhookCaller');
