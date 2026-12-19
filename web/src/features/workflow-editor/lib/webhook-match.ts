/** An entry of the allowlist as the editor matches an address against it. */
export interface WebhookTarget {
  readonly label: string;
  readonly origin: string;
  readonly pathPrefix: string;
}

/** The scheme, the host (with its port) and the path of an absolute `http(s)` address. */
const ADDRESS = /^(https?):\/\/([^/?#\s]+)([^?#\s]*)/i;

/** The origin and the path of an address — `null` for text that is no absolute address yet. */
function partsOf(url: string): { readonly origin: string; readonly path: string } | null {
  const match = ADDRESS.exec(url);
  if (match === null) {
    return null;
  }
  const path = String(match[3]);
  return { origin: `${String(match[1])}://${String(match[2])}`, path: path === '' ? '/' : path };
}

/**
 * The entry an address is inside — the origin exactly, the path under its prefix, the rule of the
 * backend (plan 37, B-09) —, or `null`. Only a hint on screen: the validator decides.
 */
export function webhookOf<T extends WebhookTarget>(url: string, entries: readonly T[]): T | null {
  const parts = partsOf(url.trim());
  if (parts === null) {
    return null;
  }
  return (
    entries.find(
      (entry) =>
        entry.origin.toLowerCase() === parts.origin.toLowerCase() &&
        parts.path.startsWith(entry.pathPrefix),
    ) ?? null
  );
}

/** Where an address of [entry] starts — what "start from" writes. */
export function startOf(entry: WebhookTarget): string {
  return `${entry.origin}${entry.pathPrefix}`;
}
