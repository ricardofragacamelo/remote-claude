/**
 * Whether mail leaves this server, and the one address the caller's mail goes to (plan 37, B-07,
 * D-07) — what Settings › Email shows.
 */
export interface MailStatus {
  readonly configured: boolean;
  /** What the identity provider verified in the caller's latest token; `null` before one. */
  readonly address: string | null;
  /** When the caller last sent a test, as an ISO instant; `null` for never. */
  readonly lastTestAt: string | null;
}

/**
 * One entry of the `webhooks:` section of the allowlist the caller may use (plan 37, B-08, D-09):
 * never a header's value, only its name.
 */
export interface WebhookEntry {
  readonly label: string;
  readonly origin: string;
  readonly pathPrefix: string;
  readonly headers: readonly string[];
}
