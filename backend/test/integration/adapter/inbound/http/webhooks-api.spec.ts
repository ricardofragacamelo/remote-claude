import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { AllowlistReloadSignal } from '@infra/config/allowlist-reload.signal';
import { SUBJECT } from '../../../../support/app/test-app';
import { startWebhookReceiver } from '../../../../support/webhook/webhook-receiver';
import type { WebhookReceiver } from '../../../../support/webhook/webhook-receiver';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/** The fake secret of a header file — never a real one (`.gitleaks.toml` lists it). */
const SECRET = 'rc-test-webhook-secret-0000';

/** The webhooks of plan 37 (F2) through the real application, PostgreSQL and a server on loopback. */
describe('the webhooks — plan 37, F2', () => {
  let receiver: WebhookReceiver;
  let w: WorkflowApp;
  let allowlistText: string;
  let secretFile: string;

  beforeAll(async () => {
    receiver = await startWebhookReceiver();
    w = await startWorkflowApp({ RC_WEBHOOK_MAX_RESPONSE_BYTES: '2048' });
    allowlistText = readFileSync(w.harness.allowlist.file, 'utf8');
    secretFile = path.join(mkdtempSync(path.join(tmpdir(), 'rc-webhook-')), 'token');
  });

  afterAll(async () => {
    await w.stop();
    await receiver.stop();
  });

  /** The allowlist file with [section] after the roots — written, never reloaded by itself. */
  function writeWebhooks(section: string): void {
    writeFileSync(w.harness.allowlist.file, `${allowlistText}${section}`);
  }

  function reload(): void {
    w.harness.app.get(AllowlistReloadSignal).reload();
  }

  const SECTION = () =>
    [
      'webhooks:',
      '  - label: Local CI',
      `    origin: ${receiver.origin}`,
      '    pathPrefix: /hooks/',
      `    users: [${SUBJECT}]`,
      '    headers:',
      `      Authorization: { file: ${secretFile} }`,
      '      X-Source: remote-claude',
      '  - label: Somebody else',
      `    origin: ${receiver.origin}`,
      '    pathPrefix: /other/',
      '    users: [auth|other]',
      '',
    ].join('\n');

  beforeEach(async () => {
    await w.reset();
    writeFileSync(secretFile, `${SECRET}\n`);
    writeWebhooks(SECTION());
    reload();
    receiver.received.length = 0;
    receiver.answers.length = 0;
  });

  const CALL = (url = `${receiver.origin}/hooks/build`) =>
    workflowText(
      'Chamar',
      `  hook: { action: webhook.call, url: "${url}", body: '{"run": "{{ run.id }}"}', next: [{ goto: tell }] }\n  tell: { action: notify, message: "{{ steps.hook.output.status }}" }`,
    );

  describe('the allowlist — B-08', () => {
    it('lists the entries of the caller, with the names of the headers and no value — S-45', async () => {
      const mine = await w.http().get('/webhooks/allowlist').set(w.auth()).expect(200);
      expect(mine.body).toEqual({
        entries: [
          {
            label: 'Local CI',
            origin: receiver.origin,
            pathPrefix: '/hooks/',
            headers: ['Authorization', 'X-Source'],
          },
        ],
      });
      expect(JSON.stringify(mine.body)).not.toMatch(/rc-test-webhook|remote-claude"|token/);

      const other = await w.identity.accessToken({ subject: 'auth|other' });
      const theirs = await w
        .http()
        .get('/webhooks/allowlist')
        .set({ authorization: `Bearer ${other}` })
        .expect(200);
      expect(theirs.body.entries.map((entry: { label: string }) => entry.label)).toEqual([
        'Somebody else',
      ]);
      await w.http().get('/webhooks/allowlist').expect(401);
    });

    it('changes the list on the explicit reload, and not on an edit alone — S-44', async () => {
      writeWebhooks('');
      const before = await w.http().get('/webhooks/allowlist').set(w.auth()).expect(200);
      expect(before.body.entries).toHaveLength(1);

      reload();
      const after = await w.http().get('/webhooks/allowlist').set(w.auth()).expect(200);
      expect(after.body.entries).toEqual([]);
    });

    it('keeps the list in force when the edited file is invalid — S-44', async () => {
      writeWebhooks(SECTION().replace('pathPrefix: /hooks/', 'pathPrefix: hooks/'));
      reload();

      const still = await w.http().get('/webhooks/allowlist').set(w.auth()).expect(200);
      expect(still.body.entries).toHaveLength(1);
    });
  });

  describe('webhook.call — B-09, B-10', () => {
    it('calls with the secret header and the key, outputs the answer, and says it in the trail — S-58, S-63, S-67', async () => {
      receiver.answers.push({ status: 200, body: '{"build":"queued"}' });
      const runId = await w.start(CALL());
      const run = await w.settled(runId, 'succeeded');

      expect(run.steps.find((step) => step.step === 'hook')?.output).toEqual({
        status: 200,
        ok: true,
        body: '{"build":"queued"}',
      });
      const [call] = receiver.received;
      expect(call?.headers).toMatchObject({
        authorization: SECRET,
        'x-source': 'remote-claude',
        'idempotency-key': `${runId}-0-hook-1`,
        'content-type': 'application/json',
      });
      expect(call?.body).toBe(`{"run": "${runId}"}`);
      const trail = await w.query<{ details: Record<string, unknown> }>(
        sql`SELECT details FROM audit_events WHERE kind = 'workflow.delivered'`,
      );
      expect(trail.map((row) => row.details)).toEqual([
        {
          channel: 'webhook',
          step: 'hook',
          visit: 1,
          entry: 'Local CI',
          status: 200,
          bytes: 18,
          attempts: 1,
          outcome: 'accepted',
        },
      ]);
      const kept = await w.query<{ answer: Record<string, unknown> }>(
        sql`SELECT answer FROM workflow_deliveries WHERE run_id = ${runId}`,
      );
      expect(kept[0]?.answer).toEqual({ status: 200, ok: true, body: '{"build":"queued"}' });
    });

    it('saves invalid a url outside the entries of the owner, and imports it invalid — S-59', async () => {
      for (const url of ['https://elsewhere.example.com/hooks/a', `${receiver.origin}/other/a`]) {
        const created = await w
          .http()
          .post('/workflows')
          .set(w.auth())
          .send({ yaml: CALL(url) })
          .expect(201);
        expect(created.body.latest.head.valid).toBe(false);
        expect(created.body.latest.check.errors).toEqual([
          expect.objectContaining({
            path: 'steps.hook.url',
            messageKey: 'workflow.error.webhookNotAllowed',
            params: { url },
          }),
        ]);
      }
      const imported = await w
        .http()
        .post('/workflows/import')
        .set(w.auth())
        .send({ yaml: CALL('https://elsewhere.example.com/hooks/a') })
        .expect(201);
      expect(imported.body.imported[0]).toMatchObject({ valid: false });
    });

    it('fails without calling when the entry left the allowlist after the activation — S-62', async () => {
      const { id } = await w.activate(CALL());
      writeWebhooks('');
      reload();
      const run = await w
        .http()
        .post(`/workflows/${id}/runs`)
        .set(w.auth())
        .send({ inputs: {} })
        .expect(202);
      const failed = await w.settled(run.body.runId as string, 'failed');

      expect(failed.steps.find((step) => step.error !== null)?.error).toMatchObject({
        kind: 'deliveryFailed',
        params: { channel: 'webhook', outcome: 'refusedByPolicy' },
        remediations: ['retry', 'ignoreAndContinue', 'stop'],
      });
      expect(receiver.received).toEqual([]);
    });

    it('fails an answer past the ceiling, and the retry calls again with the same key — S-125', async () => {
      receiver.answers.push({ status: 200, body: 'x'.repeat(2_049) });
      const runId = await w.start(CALL());
      const failed = await w.settled(runId, 'failed');
      const entry = failed.steps.find((step) => step.error !== null);
      expect(entry?.error).toMatchObject({
        params: { channel: 'webhook', outcome: 'responseTooLarge' },
      });
      expect(receiver.received).toHaveLength(1);

      await w
        .http()
        .post(`/workflow-runs/${runId}/remediations`)
        .set(w.auth())
        .send({ error: entry?.seq, action: 'retry' })
        .expect(202);
      await w.settled(runId, 'succeeded');
      expect(receiver.received.map((call) => call.headers['idempotency-key'])).toEqual([
        `${runId}-0-hook-1`,
        `${runId}-0-hook-1`,
      ]);
    });

    it('never says the value of a header file — not in the log, an error, the trail or an export — S-46', async () => {
      receiver.answers.push({ status: 500 }, { status: 500 }, { status: 500 });
      const { id } = await w.activate(CALL());
      const run = await w
        .http()
        .post(`/workflows/${id}/runs`)
        .set(w.auth())
        .send({ inputs: {} })
        .expect(202);
      const runId = run.body.runId as string;
      const failed = await w.settled(runId, 'failed');
      writeFileSync(secretFile, '');
      const exported = await w.http().get(`/workflows/${id}/export`).set(w.auth()).expect(200);
      const record = await w.http().get(`/workflow-runs/${runId}/text`).set(w.auth()).expect(200);
      const trail = await w.query(sql`SELECT details FROM audit_events`);

      expect(failed.steps.find((step) => step.error !== null)?.error).toMatchObject({
        params: { channel: 'webhook', outcome: 'status', status: 500 },
      });
      for (const said of [
        JSON.stringify(w.harness.log.lines),
        JSON.stringify(failed),
        exported.text as string,
        record.text as string,
        JSON.stringify(trail),
      ]) {
        expect(said).not.toContain(SECRET);
      }
    });
  });
});
