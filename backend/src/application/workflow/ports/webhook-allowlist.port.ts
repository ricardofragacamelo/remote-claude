import type { WebhookTarget } from '@domain/workflow';

/** A fixed header of an entry: its value written in the file, or a file read when a call goes out. */
export type WebhookHeaderValue =
  | { readonly kind: 'literal'; readonly value: string }
  | { readonly kind: 'file'; readonly file: string };

/**
 * An entry of the `webhooks:` section of the allowlist file (plan 37, B-08, D-09): where a
 * `webhook.call` may go, who may make it, and the headers it carries — a secret as a file, read when
 * the call goes out, so a file changed on the disk counts at the next call (S-47).
 */
export interface WebhookEntry extends WebhookTarget {
  /** OIDC subjects that may use it — empty is nobody. */
  readonly users: ReadonlySet<string>;
  /** By name, as the file writes it. */
  readonly headers: ReadonlyMap<string, WebhookHeaderValue>;
}

/**
 * The `webhooks:` section in force (plan 37, B-08): read on **every** use, never captured — what the
 * explicit reload of the allowlist changes reaches the next call and the next validation (S-44, S-62).
 */
export interface WebhookAllowlistSource {
  webhooks(): readonly WebhookEntry[];
}

export const WEBHOOK_ALLOWLIST_SOURCE = Symbol('WebhookAllowlistSource');

/** The entries of [source] [userId] may use (S-45). */
export function webhooksOf(
  source: WebhookAllowlistSource,
  userId: string,
): readonly WebhookEntry[] {
  return source.webhooks().filter((entry) => entry.users.has(userId));
}
