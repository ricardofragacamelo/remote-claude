/**
 * The address of the client of a connection (plan 14, D-06, S-153).
 *
 * The TCP peer, always — unless the peer is a reverse proxy the configuration declares, and then the
 * last hop it appended to `X-Forwarded-For`, which is the only part of that header the proxy vouches
 * for. A forwarded header from anybody else is never read: anybody can write one.
 *
 * @param peer the address of the TCP connection, as the socket reports it
 * @param forwardedFor the `X-Forwarded-For` header of the upgrade request, if any
 * @param trustedProxies the proxies of `RC_TRUSTED_PROXIES`
 */
export function clientAddress(
  peer: string | null,
  forwardedFor: string | readonly string[] | undefined,
  trustedProxies: readonly string[],
): string | null {
  const direct = normalised(peer);

  if (direct === null || !trustedProxies.includes(direct) || forwardedFor === undefined) {
    return direct;
  }

  const hops = (typeof forwardedFor === 'string' ? [forwardedFor] : [...forwardedFor])
    .flatMap((header) => header.split(','))
    .map((hop) => hop.trim())
    .filter((hop) => hop !== '');

  return normalised(hops.at(-1) ?? null) ?? direct;
}

/** An IPv4 address the socket reports mapped into IPv6, written as the IPv4 it is. */
function normalised(address: string | null): string | null {
  if (address === null || address === '') {
    return null;
  }

  return address.startsWith('::ffff:') && address.includes('.') ? address.slice(7) : address;
}
