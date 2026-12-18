import { afterEach, describe, expect, it, vi } from 'vitest';

import type { WebhookEntry, WebhookRequest } from '@application/workflow';
import { HttpWebhookCaller } from '@adapter/outbound/webhook/http-webhook.adapter';
import type { WebhookLimits } from '@adapter/outbound/webhook/http-webhook.adapter';
import { addressAllowed, hostOf, pinnedLookup } from '@adapter/outbound/webhook/webhook-network';
import type {
  ResolvedAddress,
  TransportRequest,
  TransportResponse,
} from '@adapter/outbound/webhook/webhook-network';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { FakeWebhookAllowlist, webhookEntry } from '../../../../support/workflow/fake-webhooks';
import { WORKFLOW_OWNER } from '../../../../support/builders/workflow.builder';

/** The fake secret of a header file — never a real one (`.gitleaks.toml` lists it). */
const SECRET = 'rc-test-webhook-secret-0000';

/** An answer of the dubbed transport. */
interface Scripted {
  readonly status: number;
  readonly location?: string;
  readonly chunks?: readonly string[];
  /** Milliseconds before the answer comes, on the fake clock. */
  readonly after?: number;
  readonly error?: Error;
}

const encoder = new TextEncoder();

/** The resolver and the transport of a test: what each name resolves to, and the answers in order. */
function network(names: Readonly<Record<string, readonly string[]>> = {}) {
  const lookups: string[] = [];
  const requests: TransportRequest[] = [];
  const answers: Scripted[] = [];
  const discarded: number[] = [];
  const seen = new Map<string, number>();

  const resolve = (hostname: string): Promise<ResolvedAddress> => {
    lookups.push(hostname);
    const count = seen.get(hostname) ?? 0;
    seen.set(hostname, count + 1);
    const list = names[hostname] ?? ['93.184.216.34'];
    const address = list[Math.min(count, list.length - 1)] as string;
    if (address === 'ENOTFOUND') {
      return Promise.reject(Object.assign(new Error('nope'), { code: 'ENOTFOUND' }));
    }
    return Promise.resolve({ address, family: address.includes(':') ? 6 : 4 });
  };

  const transport = async (request: TransportRequest): Promise<TransportResponse> => {
    requests.push(request);
    const answer = answers.shift() ?? { status: 200, chunks: ['{"ok":true}'] };
    if (answer.after !== undefined) {
      await new Promise<void>((done, fail) => {
        const timer = setTimeout(done, answer.after);
        request.signal.addEventListener('abort', () => {
          clearTimeout(timer);
          fail(new Error('aborted'));
        });
      });
    }
    if (answer.error !== undefined) {
      throw answer.error;
    }
    const index = requests.length;
    return {
      status: answer.status,
      location: answer.location ?? null,
      body: (async function* chunks() {
        for (const chunk of answer.chunks ?? []) {
          yield encoder.encode(chunk);
        }
      })(),
      discard: () => {
        discarded.push(index);
      },
    };
  };

  return { resolve, transport, lookups, requests, answers, discarded };
}

const CI = webhookEntry({
  label: 'CI',
  origin: 'https://ci.example.com',
  pathPrefix: '/hooks/',
  headers: new Map([
    ['Authorization', { kind: 'file', file: '/secrets/ci-token' }],
    ['X-Source', { kind: 'literal', value: 'remote-claude' }],
  ]),
});
const OTHER = webhookEntry({
  label: 'Other',
  origin: 'https://other.example.com',
  pathPrefix: '/',
});
const LOCAL = webhookEntry({ label: 'Local', origin: 'http://localhost:9000', pathPrefix: '/' });

function caller(
  options: {
    entries?: readonly WebhookEntry[];
    names?: Readonly<Record<string, readonly string[]>>;
    limits?: WebhookLimits;
    readSecret?: (file: string) => Promise<string>;
  } = {},
) {
  const net = network(options.names);
  const log = new RecordingLogger();
  const limits = options.limits ?? { timeoutMs: 1_000, maxResponseBytes: 64 };
  const files = new Map([['/secrets/ci-token', SECRET]]);
  const subject = new HttpWebhookCaller({
    allowlist: new FakeWebhookAllowlist(options.entries ?? [CI, OTHER, LOCAL]),
    resolve: net.resolve,
    transport: net.transport,
    limits,
    logger: log.logger,
    readSecret:
      options.readSecret ??
      ((file) => {
        const text = files.get(file);
        return text === undefined ? Promise.reject(new Error(file)) : Promise.resolve(text);
      }),
    now: () => 0,
  });
  return { subject, net, log, limits, files };
}

function call(overrides: Partial<WebhookRequest> = {}): WebhookRequest {
  return {
    userId: WORKFLOW_OWNER,
    url: 'https://ci.example.com/hooks/build',
    method: 'POST',
    body: '{"a":1}',
    idempotencyKey: 'run-0-hook-1',
    ...overrides,
  };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('HttpWebhookCaller — the call — plan 37, B-09', () => {
  it('calls a matching url with the entry headers and the Idempotency-Key — S-48', async () => {
    const { subject, net } = caller();

    const result = await subject.call(call());

    expect(result).toEqual({
      kind: 'answered',
      entry: 'CI',
      status: 200,
      body: '{"ok":true}',
      location: null,
      bytes: 11,
    });
    const [sent] = net.requests;
    expect(sent?.url.href).toBe('https://ci.example.com/hooks/build');
    expect(sent?.method).toBe('POST');
    expect(sent?.body).toBe('{"a":1}');
    expect(sent?.headers).toEqual({
      Authorization: SECRET,
      'X-Source': 'remote-claude',
      'Content-Type': 'application/json',
      'Idempotency-Key': 'run-0-hook-1',
    });
  });

  it('sends no Content-Type without a body', async () => {
    const { subject, net } = caller();

    await subject.call(call({ body: null, method: 'PUT' }));

    expect(net.requests[0]?.headers).not.toHaveProperty('Content-Type');
    expect(net.requests[0]?.method).toBe('PUT');
  });

  it.each([
    'https://ci.example.com/hooks/../admin',
    'https://ci.example.com/hooks/%2e%2e/admin',
    'https://ci.example.com:8443/hooks/build',
    'https://nowhere.example.com/x',
  ])('refuses %s without opening anything — S-49', async (url) => {
    const { subject, net } = caller();

    expect(await subject.call(call({ url }))).toEqual({
      kind: 'failed',
      entry: null,
      outcome: 'refusedByPolicy',
    });
    expect(net.lookups).toEqual([]);
    expect(net.requests).toEqual([]);
  });

  it('refuses an entry the owner is not in — S-49', async () => {
    const { subject, net } = caller({ entries: [webhookEntry({ users: ['someone|else'] })] });

    expect((await subject.call(call())).kind).toBe('failed');
    expect(net.requests).toEqual([]);
  });

  it.each([
    '0.0.0.0',
    '0.1.2.3',
    '::',
    '224.0.0.1',
    '239.255.255.250',
    '255.255.255.255',
    'ff02::1',
    '::ffff:0.0.0.0',
  ])(
    'refuses a name that resolves to %s, listed or not, before connecting — S-50',
    async (address) => {
      const { subject, net } = caller({ names: { 'ci.example.com': [address] } });

      expect(await subject.call(call())).toEqual({
        kind: 'failed',
        entry: 'CI',
        outcome: 'refusedByPolicy',
      });
      expect(net.requests).toEqual([]);
    },
  );

  it.each([
    '127.0.0.1',
    '10.1.2.3',
    '192.168.0.10',
    '169.254.169.254',
    '::1',
    'fc00::1',
    'fd12::3',
    '::ffff:10.0.0.1',
  ])('calls a listed name that resolves to %s, at that address — S-51', async (address) => {
    const { subject, net } = caller({ names: { 'ci.example.com': [address] } });

    expect((await subject.call(call())).kind).toBe('answered');
    expect(net.requests[0]?.address.address).toBe(address);
    expect(net.requests[0]?.url.hostname).toBe('ci.example.com');
  });

  it('resolves once and connects to the first answer — no second lookup to rebind — S-52', async () => {
    const { subject, net } = caller({
      names: { 'ci.example.com': ['93.184.216.34', '127.0.0.1'] },
    });

    await subject.call(call());

    expect(net.lookups).toEqual(['ci.example.com']);
    expect(net.requests[0]?.address).toEqual({ address: '93.184.216.34', family: 4 });
  });

  it('takes http only to loopback, whatever the name resolves to', async () => {
    const ok = caller({ names: { localhost: ['127.0.0.1'] } });
    expect((await ok.subject.call(call({ url: 'http://localhost:9000/x' }))).kind).toBe('answered');

    const moved = caller({ names: { localhost: ['10.0.0.5'] } });
    expect(await moved.subject.call(call({ url: 'http://localhost:9000/x' }))).toMatchObject({
      outcome: 'refusedByPolicy',
    });
    expect(moved.net.requests).toEqual([]);
  });

  it('turns a time past the ceiling into timeout, and lets one 1 ms under it pass — S-54', async () => {
    vi.useFakeTimers();
    const late = caller();
    late.net.answers.push({ status: 200, after: 1_001, chunks: ['x'] });
    const lateCall = late.subject.call(call());
    await vi.advanceTimersByTimeAsync(1_001);
    expect(await lateCall).toEqual({ kind: 'failed', entry: 'CI', outcome: 'timeout' });

    const close = caller();
    close.net.answers.push({ status: 200, after: 999, chunks: ['x'] });
    const closeCall = close.subject.call(call());
    await vi.advanceTimersByTimeAsync(999);
    expect((await closeCall).kind).toBe('answered');
  });

  it('reads an answer exactly at the ceiling whole, and stops one byte past it — S-55', async () => {
    const exact = caller();
    exact.net.answers.push({ status: 200, chunks: ['a'.repeat(32), 'b'.repeat(32)] });
    const whole = await exact.subject.call(call());
    expect(whole).toMatchObject({ kind: 'answered', bytes: 64 });

    const over = caller();
    over.net.answers.push({ status: 200, chunks: ['a'.repeat(64), 'b', 'never read'] });
    expect(await over.subject.call(call())).toEqual({
      kind: 'failed',
      entry: 'CI',
      outcome: 'responseTooLarge',
    });
    expect(over.net.discarded).toEqual([1]);
  });

  it('turns a refused connection and a name that does not resolve into unreachable — S-56', async () => {
    const refused = caller();
    refused.net.answers.push({
      status: 0,
      error: Object.assign(new Error('refused'), { code: 'ECONNREFUSED' }),
    });
    expect(await refused.subject.call(call())).toEqual({
      kind: 'failed',
      entry: 'CI',
      outcome: 'unreachable',
    });

    const unknown = caller({ names: { 'ci.example.com': ['ENOTFOUND'] } });
    expect(await unknown.subject.call(call())).toMatchObject({ outcome: 'unreachable' });
  });

  it('logs the entry, the status, the time and the bytes — never a header or the body — S-57', async () => {
    const { subject, log } = caller();

    await subject.call(call({ body: '{"private":"payload-text"}' }));

    const [line] = log.withOp('webhook.call');
    expect(line).toMatchObject({
      level: 'debug',
      entry: 'CI',
      status: 200,
      outcome: 'answered',
      bytes: 11,
      hops: 1,
      durationMs: 0,
    });
    const all = JSON.stringify(log.lines);
    expect(all).not.toContain(SECRET);
    expect(all).not.toContain('payload-text');
    expect(all).not.toContain('{"ok":true}');
    expect(all).not.toContain('/hooks/build');
  });
});

describe('HttpWebhookCaller — the headers of an entry — plan 37, B-08', () => {
  it('reads a header file at each call, so a changed file counts at once — S-47', async () => {
    const { subject, net, files } = caller();

    await subject.call(call());
    files.set('/secrets/ci-token', 'rc-test-webhook-secret-0001');
    await subject.call(call());

    expect(net.requests.map((request) => request.headers['Authorization'])).toEqual([
      SECRET,
      'rc-test-webhook-secret-0001',
    ]);
  });

  it('refuses the call when a header file is gone, and never says its path or value — S-46', async () => {
    const { subject, net, log, files } = caller();
    files.delete('/secrets/ci-token');

    expect(await subject.call(call())).toEqual({
      kind: 'failed',
      entry: 'CI',
      outcome: 'refusedByPolicy',
    });
    expect(net.requests).toEqual([]);
    expect(log.withOp('webhook.secret')[0]).toMatchObject({ level: 'warn', code: null });
    expect(JSON.stringify(log.lines)).not.toContain('/secrets/ci-token');
  });

  it('refuses a header file whose text would break the request', async () => {
    const { subject, net } = caller({ readSecret: () => Promise.resolve('a\r\nX-Evil: 1') });

    expect((await subject.call(call())).kind).toBe('failed');
    expect(net.requests).toEqual([]);
  });

  it('says the code of an unreadable file, when it has one', async () => {
    const { subject, log } = caller({
      readSecret: () => Promise.reject(Object.assign(new Error('x'), { code: 'EACCES' })),
    });

    await subject.call(call());

    expect(log.withOp('webhook.secret')[0]?.['code']).toBe('EACCES');
  });
});

describe('HttpWebhookCaller — redirects — plan 37, D-11', () => {
  it('stops at a redirect out of the allowlist: 302, ok false, the Location, no connection — S-53', async () => {
    const { subject, net } = caller();
    net.answers.push({ status: 302, location: 'https://evil.example.com/steal' });

    expect(await subject.call(call())).toEqual({
      kind: 'answered',
      entry: 'CI',
      status: 302,
      body: '',
      location: 'https://evil.example.com/steal',
      bytes: 0,
    });
    expect(net.requests).toHaveLength(1);
    expect(net.lookups).toEqual(['ci.example.com']);
    expect(net.discarded).toEqual([1]);
  });

  it('stops at a redirect to a listed name that resolves somewhere refused', async () => {
    const { subject, net } = caller({ names: { 'other.example.com': ['0.0.0.0'] } });
    net.answers.push({ status: 307, location: 'https://other.example.com/x' });

    expect(await subject.call(call())).toMatchObject({
      status: 307,
      location: 'https://other.example.com/x',
    });
    expect(net.requests).toHaveLength(1);
  });

  it('stops at a Location that is no address', async () => {
    const { subject, net } = caller();
    net.answers.push({ status: 301, location: 'http://[bad' });

    expect(await subject.call(call())).toMatchObject({ status: 301, location: 'http://[bad' });
    expect(net.requests).toHaveLength(1);
  });

  it('follows 307 on the same origin with method, body, headers and key; 303 becomes GET — S-120', async () => {
    const { subject, net } = caller();
    net.answers.push({ status: 307, location: '/hooks/moved' });
    net.answers.push({ status: 303, location: '/hooks/status' });

    const result = await subject.call(call());

    expect(result).toMatchObject({ kind: 'answered', status: 200 });
    const [first, second, third] = net.requests;
    expect(second?.url.href).toBe('https://ci.example.com/hooks/moved');
    expect(second?.method).toBe('POST');
    expect(second?.body).toBe('{"a":1}');
    expect(second?.headers).toEqual(first?.headers);
    expect(third?.method).toBe('GET');
    expect(third?.body).toBeNull();
    expect(third?.headers).toEqual({
      Authorization: SECRET,
      'X-Source': 'remote-claude',
      'Idempotency-Key': 'run-0-hook-1',
    });
  });

  it('follows to another listed origin without the entry headers, resolving it once — S-121', async () => {
    const { subject, net } = caller({ names: { 'other.example.com': ['10.0.0.7', '8.8.8.8'] } });
    net.answers.push({ status: 308, location: 'https://other.example.com/in' });

    await subject.call(call());

    const second = net.requests[1];
    expect(second?.headers).toEqual({
      'Content-Type': 'application/json',
      'Idempotency-Key': 'run-0-hook-1',
    });
    expect(second?.address.address).toBe('10.0.0.7');
    expect(net.lookups).toEqual(['ci.example.com', 'other.example.com']);
  });

  it('follows three hops and answers the fourth with its Location, unconnected — S-122', async () => {
    const { subject, net } = caller();
    for (const path of ['/hooks/1', '/hooks/2', '/hooks/3', '/hooks/4']) {
      net.answers.push({ status: 302, location: path });
    }

    const result = await subject.call(call());

    expect(net.requests.map((request) => request.url.pathname)).toEqual([
      '/hooks/build',
      '/hooks/1',
      '/hooks/2',
      '/hooks/3',
    ]);
    expect(result).toEqual({
      kind: 'answered',
      entry: 'CI',
      status: 302,
      body: '',
      location: '/hooks/4',
      bytes: 0,
    });
  });

  it('reads a 3xx with no Location, or one that is not a redirect, as an answer', async () => {
    const { subject, net } = caller();
    net.answers.push({ status: 302 });
    net.answers.push({ status: 304, location: '/hooks/x' });

    expect(await subject.call(call())).toMatchObject({ status: 302, location: null });
    expect(await subject.call(call())).toMatchObject({ status: 304, location: null });
  });
});

describe('HttpWebhookCaller — the ceilings in force — plan 37, D-27', () => {
  it('reads the ceilings at each call, so a change counts without a restart', async () => {
    const limits = { timeoutMs: 1_000, maxResponseBytes: 64 };
    const { subject, net } = caller({ limits });
    net.answers.push({ status: 200, chunks: ['x'.repeat(10)] });
    net.answers.push({ status: 200, chunks: ['x'.repeat(10)] });

    expect((await subject.call(call())).kind).toBe('answered');
    limits.maxResponseBytes = 5;
    expect(await subject.call(call())).toMatchObject({ outcome: 'responseTooLarge' });
  });
});

describe('the network rules — plan 37, D-10', () => {
  it('takes https everywhere allowed, and http to loopback only', () => {
    expect(addressAllowed({ address: '8.8.8.8', family: 4 }, 'https:')).toBe(true);
    expect(addressAllowed({ address: '8.8.8.8', family: 4 }, 'http:')).toBe(false);
    expect(addressAllowed({ address: '127.0.0.9', family: 4 }, 'http:')).toBe(true);
    expect(addressAllowed({ address: '::1', family: 6 }, 'http:')).toBe(true);
    expect(addressAllowed({ address: '::ffff:127.0.0.1', family: 6 }, 'http:')).toBe(true);
  });

  it('reads the host of an IPv6 address without its brackets', () => {
    expect(hostOf(new URL('https://[::1]:8443/x'))).toBe('::1');
    expect(hostOf(new URL('https://ci.example.com/x'))).toBe('ci.example.com');
  });

  it('answers the checked address to every lookup, one or all — S-52', () => {
    const lookup = pinnedLookup({ address: '10.0.0.7', family: 4 });
    const heard: unknown[][] = [];

    lookup('ci.example.com', { all: true }, (...args: unknown[]) => heard.push(args));
    lookup('ci.example.com', {}, (...args: unknown[]) => heard.push(args));

    expect(heard).toEqual([
      [null, [{ address: '10.0.0.7', family: 4 }]],
      [null, '10.0.0.7', 4],
    ]);
  });
});
