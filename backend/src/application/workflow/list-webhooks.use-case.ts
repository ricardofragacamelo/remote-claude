import { webhooksOf } from './ports/webhook-allowlist.port';
import type { WebhookAllowlistSource } from './ports/webhook-allowlist.port';

/** An entry as a person sees it: where it goes, and the names of its headers — never a value. */
export interface WebhookView {
  readonly label: string;
  readonly origin: string;
  readonly pathPrefix: string;
  readonly headers: readonly string[];
}

/**
 * `GET /webhooks/allowlist` (plan 37, B-08, S-45): the entries of the `webhooks:` section the caller
 * may use, as the file has them now — with the **names** of their headers and no value, secret or
 * not (D-09). Read-only: changing it is editing the file on the machine and reloading it.
 */
export class ListWebhooksUseCase {
  constructor(private readonly allowlist: WebhookAllowlistSource) {}

  execute(userId: string): readonly WebhookView[] {
    return webhooksOf(this.allowlist, userId).map((entry) => ({
      label: entry.label,
      origin: entry.origin,
      pathPrefix: entry.pathPrefix,
      headers: [...entry.headers.keys()],
    }));
  }
}
