import { readFile } from 'node:fs/promises';

import { webhooksOf } from '@application/workflow';
import type {
  WebhookAllowlistSource,
  WebhookCaller,
  WebhookEntry,
  WebhookFailure,
  WebhookRequest,
  WebhookResult,
} from '@application/workflow';
import { matchWebhook } from '@domain/workflow';
import type { WebhookMatch } from '@domain/workflow';
import type { Logger } from '@shared/logging/logger';
import { addressAllowed, hostOf } from './webhook-network';
import type {
  ResolvedAddress,
  TransportResponse,
  WebhookResolver,
  WebhookTransport,
} from './webhook-network';

/** The ceilings of a call — the configuration's own object, read at each call (`runtime`, D-27). */
export interface WebhookLimits {
  readonly timeoutMs: number;
  readonly maxResponseBytes: number;
}

/** The collaborators of {@link HttpWebhookCaller}. */
export interface HttpWebhookTools {
  readonly allowlist: WebhookAllowlistSource;
  readonly resolve: WebhookResolver;
  readonly transport: WebhookTransport;
  readonly limits: WebhookLimits;
  readonly logger: Logger;
  /** The value of a header kept in a file, read at each call (S-47). */
  readonly readSecret?: (file: string) => Promise<string>;
  readonly now?: () => number;
}

/** The redirects followed, past the first call (D-11). */
const MAX_HOPS = 3;

/** The redirects a call follows: the three that become `GET`, and the two that keep the method. */
const TO_GET: ReadonlySet<number> = new Set([301, 302, 303]);
const KEEPS_METHOD: ReadonlySet<number> = new Set([307, 308]);

/** Why a call stopped before an answer — what {@link HttpWebhookCaller.call} turns into a result. */
class CallRefused extends Error {
  constructor(readonly outcome: WebhookFailure) {
    super(outcome);
    this.name = 'CallRefused';
  }
}

/** One hop: where it goes, how, and which headers of the entry it may carry. */
interface Hop {
  readonly match: WebhookMatch<WebhookEntry>;
  readonly address: ResolvedAddress;
  readonly method: string;
  readonly body: string | null;
}

/** A file read as one header value: its text without the line end an editor adds. */
async function fileText(file: string): Promise<string> {
  return (await readFile(file, 'utf8')).replace(/\r?\n$/, '');
}

/**
 * The webhook caller over HTTP (plan 37, B-09; docs/architecture/backend/03-modules.md) — where the
 * hardening against SSRF lives, each point with its scenario:
 *
 * - the `url` matches an entry of the owner — the origin exactly, the path under the prefix once `..`
 *   and encoding are resolved — or nothing is opened (S-49);
 * - the name is **resolved once**, the address checked — never `0.0.0.0`, `::`, multicast or
 *   broadcast; `http` only to loopback; private, loopback and link-local when listed — and the
 *   connection made to **that address**, with the `Host` and the TLS name of the name (S-50…S-52);
 * - a redirect is followed only into the allowlist, matched and resolved again, three at most; what
 *   cannot be followed is the answer, with its `Location`, and nothing connects to it; the entry's
 *   headers only on its own origin; `301`/`302`/`303` become `GET` with no body (S-53, S-120…S-122);
 * - a ceiling of time for the whole call and of bytes read from the answer — past it the reading
 *   stops: `responseTooLarge`, never a body cut short (S-54, S-55).
 *
 * Logged at `debug`: the entry, the status, the duration and the bytes — never a header value, an
 * address of the call or a body (S-57).
 */
export class HttpWebhookCaller implements WebhookCaller {
  constructor(private readonly tools: HttpWebhookTools) {}

  async call(request: WebhookRequest): Promise<WebhookResult> {
    const startedAt = (this.tools.now ?? Date.now)();
    const controller = new AbortController();
    const timer = setTimeout(() => {
      controller.abort();
    }, this.tools.limits.timeoutMs);
    const entry = { label: null as string | null, hops: 0 };
    let result: WebhookResult;
    try {
      result = await this.hops(request, controller.signal, entry);
    } catch (error) {
      result = { kind: 'failed', entry: entry.label, outcome: failureOf(error, controller.signal) };
    } finally {
      clearTimeout(timer);
    }
    this.logged(result, entry.hops, startedAt);
    return result;
  }

  private async hops(
    request: WebhookRequest,
    signal: AbortSignal,
    seen: { label: string | null; hops: number },
  ): Promise<WebhookResult> {
    const entries = webhooksOf(this.tools.allowlist, request.userId);
    const first = matchWebhook(request.url, entries);
    if (first === null) {
      throw new CallRefused('refusedByPolicy');
    }
    seen.label = first.target.label;
    const origin = first.url.origin;
    const secrets = await this.headersOf(first.target);
    const address = await this.addressOf(first.url);
    if (address === null) {
      throw new CallRefused('refusedByPolicy');
    }
    let hop: Hop = { match: first, address, method: request.method, body: request.body };
    for (;;) {
      seen.hops += 1;
      const sameOrigin = hop.match.url.origin === origin;
      const response = await this.tools.transport({
        url: hop.match.url,
        address: hop.address,
        method: hop.method,
        headers: {
          ...(sameOrigin ? secrets : {}),
          ...(hop.body === null ? {} : { 'Content-Type': 'application/json' }),
          'Idempotency-Key': request.idempotencyKey,
        },
        body: hop.body,
        signal,
      });
      const next = await this.redirect(response, hop, entries, seen.hops);
      if (next === null) {
        return this.answer(first.target.label, response);
      }
      if ('stopped' in next) {
        return next.stopped;
      }
      hop = next;
    }
  }

  /**
   * The next hop of a redirect, `null` for an answer that is not one, or the redirect itself as the
   * answer — when its destination is outside the allowlist, refused, or a fourth hop (D-11). Nothing
   * connects to a destination that stops.
   */
  private async redirect(
    response: TransportResponse,
    hop: Hop,
    entries: readonly WebhookEntry[],
    hops: number,
  ): Promise<Hop | { readonly stopped: WebhookResult } | null> {
    const location = locationOf(response);
    if (location === null) {
      return null;
    }
    response.discard();
    const next =
      hops > MAX_HOPS ? null : await this.nextHop(response.status, location, hop, entries);
    return (
      next ?? {
        stopped: {
          kind: 'answered',
          entry: hop.match.target.label,
          status: response.status,
          body: '',
          location,
          bytes: 0,
        },
      }
    );
  }

  /** Where a redirect leads, when a call may go there: an entry of the owner, an allowed address. */
  private async nextHop(
    status: number,
    location: string,
    hop: Hop,
    entries: readonly WebhookEntry[],
  ): Promise<Hop | null> {
    const target = urlOf(location, hop.match.url);
    const match = target === null ? null : matchWebhook(target, entries);
    const address = match === null ? null : await this.addressOf(match.url);
    if (match === null || address === null) {
      return null;
    }
    const keeps = KEEPS_METHOD.has(status);
    return {
      match,
      address,
      method: keeps ? hop.method : 'GET',
      body: keeps ? hop.body : null,
    };
  }

  /** The address [url] goes to — resolved once — or `null` when no call may go there (D-10). */
  private async addressOf(url: URL): Promise<ResolvedAddress | null> {
    const address = await this.tools.resolve(hostOf(url));
    return addressAllowed(address, url.protocol) ? address : null;
  }

  /** The answer read up to the ceiling — past it, `responseTooLarge`, and the reading stops (S-55). */
  private async answer(label: string, response: TransportResponse): Promise<WebhookResult> {
    const ceiling = this.tools.limits.maxResponseBytes;
    const chunks: Uint8Array[] = [];
    let bytes = 0;
    for await (const chunk of response.body) {
      bytes += chunk.byteLength;
      if (bytes > ceiling) {
        response.discard();
        return { kind: 'failed', entry: label, outcome: 'responseTooLarge' };
      }
      chunks.push(chunk);
    }
    return {
      kind: 'answered',
      entry: label,
      status: response.status,
      body: Buffer.concat(chunks).toString('utf8'),
      location: null,
      bytes,
    };
  }

  /**
   * The headers of [entry], each file read now (S-47). A file that cannot be read, or whose text
   * would break the request, refuses the call — and its value is never said (S-46, D-41).
   */
  private async headersOf(entry: WebhookEntry): Promise<Record<string, string>> {
    const read = this.tools.readSecret ?? fileText;
    const headers: Record<string, string> = {};
    for (const [name, value] of entry.headers) {
      const text = value.kind === 'literal' ? value.value : await this.secret(read, value.file);
      if (/[\r\n\0]/.test(text)) {
        throw new CallRefused('refusedByPolicy');
      }
      headers[name] = text;
    }
    return headers;
  }

  private async secret(read: (file: string) => Promise<string>, file: string): Promise<string> {
    try {
      return await read(file);
    } catch (error) {
      this.tools.logger.warn(
        { op: 'webhook.secret', layer: 'adapter', module: 'workflow', code: codeOf(error) },
        'a header file of a webhook entry cannot be read; the call is refused',
      );
      throw new CallRefused('refusedByPolicy');
    }
  }

  private logged(result: WebhookResult, hops: number, startedAt: number): void {
    this.tools.logger.debug(
      {
        op: 'webhook.call',
        layer: 'adapter',
        module: 'workflow',
        entry: result.entry,
        status: result.kind === 'answered' ? result.status : null,
        outcome: result.kind === 'answered' ? 'answered' : result.outcome,
        bytes: result.kind === 'answered' ? result.bytes : 0,
        hops,
        durationMs: (this.tools.now ?? Date.now)() - startedAt,
      },
      'webhook called',
    );
  }
}

/** The `Location` of a redirect a call follows — `null` for any other answer. */
function locationOf(response: TransportResponse): string | null {
  const redirects = TO_GET.has(response.status) || KEEPS_METHOD.has(response.status);
  return redirects ? response.location : null;
}

/** [location] read against [base] — `null` when it is not an address. */
function urlOf(location: string, base: URL): string | null {
  try {
    return new URL(location, base).href;
  } catch {
    // Not swallowed: a `Location` that is no address is a redirect nobody can follow — the answer.
    return null;
  }
}

/** The system code of [error], when it has one — never its message, which may carry a path. */
function codeOf(error: unknown): string | null {
  const code = (error as { code?: unknown } | null)?.code;
  return typeof code === 'string' ? code : null;
}

/** What a thrown call comes to: its refusal, the time-out, or no connection (S-54, S-56). */
function failureOf(error: unknown, signal: AbortSignal): WebhookFailure {
  if (error instanceof CallRefused) {
    return error.outcome;
  }
  return signal.aborted ? 'timeout' : 'unreachable';
}
