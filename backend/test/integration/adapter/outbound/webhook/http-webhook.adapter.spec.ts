import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { WebhookEntry } from '@application/workflow';
import { HttpWebhookCaller } from '@adapter/outbound/webhook/http-webhook.adapter';
import { nodeResolver, nodeTransport } from '@adapter/outbound/webhook/webhook-network';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { FakeWebhookAllowlist, webhookEntry } from '../../../../support/workflow/fake-webhooks';
import { WORKFLOW_OWNER } from '../../../../support/builders/workflow.builder';
import { startWebhookReceiver } from '../../../../support/webhook/webhook-receiver';
import type { WebhookReceiver } from '../../../../support/webhook/webhook-receiver';

/** The fake secret of a header file — never a real one (`.gitleaks.toml` lists it). */
const SECRET = 'rc-test-webhook-secret-0000';

/** The webhook caller over the real network stack, against a server on loopback (plan 37, B-09). */
describe('HttpWebhookCaller over the network', () => {
  let receiver: WebhookReceiver;
  let secretFile: string;
  let entries: WebhookEntry[];
  const limits = { timeoutMs: 2_000, maxResponseBytes: 1_024 };
  const log = new RecordingLogger();

  beforeAll(async () => {
    receiver = await startWebhookReceiver();
    secretFile = path.join(mkdtempSync(path.join(tmpdir(), 'rc-webhook-')), 'token');
  });

  afterAll(async () => {
    await receiver.stop();
  });

  beforeEach(() => {
    receiver.received.length = 0;
    receiver.answers.length = 0;
    writeFileSync(secretFile, `${SECRET}\n`);
    entries = [
      webhookEntry({
        label: 'Local',
        origin: receiver.origin,
        pathPrefix: '/hooks/',
        headers: new Map([
          ['Authorization', { kind: 'file', file: secretFile }],
          ['X-Source', { kind: 'literal', value: 'remote-claude' }],
        ]),
      }),
      webhookEntry({
        label: 'By name',
        origin: `http://localhost:${String(receiver.port)}`,
        pathPrefix: '/',
      }),
    ];
  });

  function caller(): HttpWebhookCaller {
    return new HttpWebhookCaller({
      allowlist: new FakeWebhookAllowlist(entries),
      resolve: nodeResolver,
      transport: nodeTransport,
      limits,
      logger: log.logger,
    });
  }

  const request = (url: string, body: string | null = '{"a":1}') => ({
    userId: WORKFLOW_OWNER,
    url,
    method: 'POST' as const,
    body,
    idempotencyKey: 'run-1-0-hook-1',
  });

  it('delivers method, path, headers and body, and reads the answer — S-58', async () => {
    receiver.answers.push({ status: 201, body: '{"queued":true}' });

    const result = await caller().call(request(`${receiver.origin}/hooks/build?x=1`));

    expect(result).toEqual({
      kind: 'answered',
      entry: 'Local',
      status: 201,
      body: '{"queued":true}',
      location: null,
      bytes: 15,
    });
    const [call] = receiver.received;
    expect(call?.method).toBe('POST');
    expect(call?.path).toBe('/hooks/build?x=1');
    expect(call?.body).toBe('{"a":1}');
    expect(call?.headers).toMatchObject({
      authorization: SECRET,
      'x-source': 'remote-claude',
      'content-type': 'application/json',
      'content-length': '7',
      'idempotency-key': 'run-1-0-hook-1',
      host: `127.0.0.1:${String(receiver.port)}`,
    });
  });

  it('resolves a name once, keeps it as the Host, and sends no body when there is none', async () => {
    await caller().call(request(`http://localhost:${String(receiver.port)}/ping`, null));

    expect(receiver.received[0]?.headers['host']).toBe(`localhost:${String(receiver.port)}`);
    expect(receiver.received[0]?.headers).not.toHaveProperty('content-type');
    expect(receiver.received[0]?.body).toBe('');
  });

  it('reads the header file again at each call — S-47', async () => {
    await caller().call(request(`${receiver.origin}/hooks/a`));
    writeFileSync(secretFile, 'rc-test-webhook-secret-0001');
    await caller().call(request(`${receiver.origin}/hooks/a`));

    expect(receiver.received.map((call) => call.headers['authorization'])).toEqual([
      SECRET,
      'rc-test-webhook-secret-0001',
    ]);
  });

  it('follows a 307 inside the entry with the same method, body and key — S-120', async () => {
    receiver.answers.push({ status: 307, headers: { location: '/hooks/moved' } });

    const result = await caller().call(request(`${receiver.origin}/hooks/a`));

    expect(result).toMatchObject({ status: 200 });
    expect(receiver.received.map((call) => [call.method, call.path, call.body])).toEqual([
      ['POST', '/hooks/a', '{"a":1}'],
      ['POST', '/hooks/moved', '{"a":1}'],
    ]);
    expect(receiver.received[1]?.headers['idempotency-key']).toBe('run-1-0-hook-1');
  });

  it('stops a redirect that leaves the allowlist, and answers it — S-53', async () => {
    receiver.answers.push({ status: 302, headers: { location: '/admin' } });

    expect(await caller().call(request(`${receiver.origin}/hooks/a`))).toMatchObject({
      status: 302,
      location: '/admin',
    });
    expect(receiver.received).toHaveLength(1);
  });

  it('times out a server that answers too late — S-54', async () => {
    limits.timeoutMs = 100;
    receiver.answers.push({ status: 200, delayMs: 400 });

    try {
      expect(await caller().call(request(`${receiver.origin}/hooks/slow`))).toMatchObject({
        outcome: 'timeout',
      });
    } finally {
      limits.timeoutMs = 2_000;
    }
  });

  it('stops reading an answer past the ceiling — S-55', async () => {
    receiver.answers.push({ status: 200, body: 'x'.repeat(1_025) });

    expect(await caller().call(request(`${receiver.origin}/hooks/big`))).toMatchObject({
      outcome: 'responseTooLarge',
    });
  });

  it('finds nothing listening, or no TLS where https was asked, unreachable — S-56', async () => {
    const closed = await startWebhookReceiver();
    await closed.stop();
    entries.push(
      webhookEntry({ label: 'Closed', origin: closed.origin, pathPrefix: '/' }),
      webhookEntry({
        label: 'Tls',
        origin: `https://localhost:${String(receiver.port)}`,
        pathPrefix: '/',
      }),
    );

    expect(await caller().call(request(`${closed.origin}/x`))).toMatchObject({
      entry: 'Closed',
      outcome: 'unreachable',
    });
    expect(
      await caller().call(request(`https://localhost:${String(receiver.port)}/x`)),
    ).toMatchObject({ entry: 'Tls', outcome: 'unreachable' });
  });

  it('refuses a header file that is gone, calling nothing — S-46', async () => {
    writeFileSync(secretFile, '');
    entries[0] = webhookEntry({
      label: 'Local',
      origin: receiver.origin,
      pathPrefix: '/hooks/',
      headers: new Map([['Authorization', { kind: 'file', file: `${secretFile}.gone` }]]),
    });

    expect(await caller().call(request(`${receiver.origin}/hooks/a`))).toMatchObject({
      outcome: 'refusedByPolicy',
    });
    expect(receiver.received).toEqual([]);
    expect(JSON.stringify(log.lines)).not.toContain(SECRET);
    expect(log.withOp('webhook.secret').at(-1)).toMatchObject({ code: 'ENOENT' });
  });
});
