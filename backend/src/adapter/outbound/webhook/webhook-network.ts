import { lookup } from 'node:dns/promises';
import { request as httpRequest } from 'node:http';
import type { IncomingMessage, RequestOptions } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { BlockList, isIP } from 'node:net';
import type { LookupFunction } from 'node:net';

/**
 * The network under the webhook caller (plan 37, B-09): one resolution of a name, the addresses a call
 * never goes to, and a transport that connects to the address it is given — never to whatever the
 * name resolves to a second time (D-10, R-01). Each is a function, so a unit test answers it itself.
 */

/** One address a name resolved to. */
export interface ResolvedAddress {
  readonly address: string;
  readonly family: 4 | 6;
}

/** Resolves [hostname] once — an address written as one is itself. */
export type WebhookResolver = (hostname: string) => Promise<ResolvedAddress>;

/** One request, to [address], for [url] — whose host is the `Host` and the TLS name. */
export interface TransportRequest {
  readonly url: URL;
  readonly address: ResolvedAddress;
  readonly method: string;
  readonly headers: Readonly<Record<string, string>>;
  readonly body: string | null;
  readonly signal: AbortSignal;
}

/** What came back: the status, the `Location`, the body as it arrives, and how to stop reading it. */
export interface TransportResponse {
  readonly status: number;
  readonly location: string | null;
  readonly body: AsyncIterable<Uint8Array>;
  discard(): void;
}

export type WebhookTransport = (request: TransportRequest) => Promise<TransportResponse>;

/** The host of [url] as a resolver and a socket take it — an IPv6 address without its brackets. */
export function hostOf(url: URL): string {
  return url.hostname.replace(/^\[(.*)\]$/, '$1');
}

/**
 * Never a destination, listed or not (D-10, S-50): `0.0.0.0/8` and `::` (this host, "any"),
 * multicast and broadcast.
 */
const NEVER = new BlockList();
NEVER.addSubnet('0.0.0.0', 8, 'ipv4');
NEVER.addSubnet('224.0.0.0', 4, 'ipv4');
NEVER.addAddress('255.255.255.255', 'ipv4');
NEVER.addAddress('::', 'ipv6');
NEVER.addSubnet('ff00::', 8, 'ipv6');

/** This machine — the only addresses `http` may reach (D-10). */
const LOOPBACK = new BlockList();
LOOPBACK.addSubnet('127.0.0.0', 8, 'ipv4');
LOOPBACK.addAddress('::1', 'ipv6');

/** [address] as the rules read it: an IPv4 address mapped into IPv6 is the IPv4 one. */
function plain(address: ResolvedAddress): ResolvedAddress {
  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(address.address);
  return mapped === null ? address : { address: mapped[1] as string, family: 4 };
}

function inList(list: BlockList, address: ResolvedAddress): boolean {
  const { address: text, family } = plain(address);
  return list.check(text, family === 4 ? 'ipv4' : 'ipv6');
}

/**
 * Whether a call over [protocol] may connect to [address] (D-10): never `0.0.0.0`, `::`, multicast or
 * broadcast; `http` only to loopback. Private, loopback and link-local are reached when listed.
 */
export function addressAllowed(address: ResolvedAddress, protocol: string): boolean {
  if (inList(NEVER, address)) {
    return false;
  }
  return protocol === 'https:' || inList(LOOPBACK, address);
}

/** The resolver of the machine: one lookup, the first address it gives. */
export const nodeResolver: WebhookResolver = async (hostname) => {
  const family = isIP(hostname);
  if (family !== 0) {
    return { address: hostname, family: family as 4 | 6 };
  }
  const found = await lookup(hostname, { verbatim: true });
  return { address: found.address, family: found.family === 6 ? 6 : 4 };
};

/** A lookup that answers the address already checked, whatever it is asked (D-10, S-52). */
export function pinnedLookup(address: ResolvedAddress): LookupFunction {
  return (_hostname, options, callback) => {
    if (options.all === true) {
      callback(null, [{ address: address.address, family: address.family }]);
    } else {
      callback(null, address.address, address.family);
    }
  };
}

/**
 * Node's own client, connected to the address the caller checked (D-10): the `lookup` answers only
 * it, so the socket never asks the name again; the `Host` header and the TLS name stay the name's.
 * No agent: no connection kept to be reused by a call that resolved elsewhere.
 */
export const nodeTransport: WebhookTransport = (request) =>
  new Promise((resolve, reject) => {
    const { url, body } = request;
    const host = hostOf(url);
    const options: RequestOptions & { servername?: string } = {
      protocol: url.protocol,
      hostname: host,
      // Empty is the scheme's own port, as Node reads an empty one.
      port: url.port,
      path: `${url.pathname}${url.search}`,
      method: request.method,
      headers: {
        ...request.headers,
        ...(body === null ? {} : { 'Content-Length': String(Buffer.byteLength(body)) }),
      },
      lookup: pinnedLookup(request.address),
      signal: request.signal,
      agent: false,
      ...(isIP(host) === 0 ? { servername: host } : {}),
    };
    const answered = (response: IncomingMessage): void => {
      const location = response.headers.location;
      resolve({
        // A response of the client always has its status.
        status: response.statusCode as number,
        location: typeof location === 'string' ? location : null,
        body: response,
        discard: () => response.destroy(),
      });
    };
    const outgoing =
      url.protocol === 'https:' ? httpsRequest(options, answered) : httpRequest(options, answered);
    outgoing.on('error', reject);
    outgoing.end(body ?? undefined);
  });
