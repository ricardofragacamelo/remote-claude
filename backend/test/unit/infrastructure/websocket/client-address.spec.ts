import { describe, expect, it } from 'vitest';

import { clientAddress } from '@infra/websocket/client-address';

/** The address of whoever answered — plan 14, D-06, S-153. */
describe('clientAddress', () => {
  it('is the TCP peer, and a forwarded header nobody vouched for is never read', () => {
    expect(clientAddress('203.0.113.9', '198.51.100.1', [])).toBe('203.0.113.9');
    expect(clientAddress('203.0.113.9', '198.51.100.1', ['10.0.0.1'])).toBe('203.0.113.9');
  });

  it('behind a declared proxy, the last hop the proxy added', () => {
    expect(clientAddress('10.0.0.1', '1.2.3.4, 198.51.100.7', ['10.0.0.1'])).toBe('198.51.100.7');
    expect(clientAddress('10.0.0.1', ['1.2.3.4', '198.51.100.8 '], ['10.0.0.1'])).toBe(
      '198.51.100.8',
    );
  });

  it('a declared proxy with no header, or an empty one, is the client itself', () => {
    expect(clientAddress('10.0.0.1', undefined, ['10.0.0.1'])).toBe('10.0.0.1');
    expect(clientAddress('10.0.0.1', ' , ', ['10.0.0.1'])).toBe('10.0.0.1');
  });

  it('writes an IPv4 the socket mapped into IPv6 as the IPv4 it is', () => {
    expect(clientAddress('::ffff:203.0.113.9', undefined, [])).toBe('203.0.113.9');
    expect(clientAddress('::ffff:10.0.0.1', '::ffff:1.2.3.4', ['10.0.0.1'])).toBe('1.2.3.4');
    expect(clientAddress('::1', undefined, [])).toBe('::1');
  });

  it('no peer is no address', () => {
    expect(clientAddress(null, '1.2.3.4', [])).toBeNull();
    expect(clientAddress('', undefined, [])).toBeNull();
  });
});
