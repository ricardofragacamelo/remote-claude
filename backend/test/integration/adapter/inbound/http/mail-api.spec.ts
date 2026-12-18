import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { addressDigest } from '@domain/mail';
import { EMAIL } from '../../../../support/identity/fake-oidc';
import { startSmtpDouble } from '../../../../support/mail/smtp-double';
import type { SmtpDouble } from '../../../../support/mail/smtp-double';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';
import { waitFor } from '../../../../support/app/wait-for';
import { SUBJECT } from '../../../../support/app/test-app';

/** The mail of plan 37 (F1) through the real application, PostgreSQL and an SMTP server in process. */
describe('the mail — plan 37, F1', () => {
  let smtp: SmtpDouble;
  let w: WorkflowApp;

  beforeAll(async () => {
    smtp = await startSmtpDouble();
    w = await startWorkflowApp(smtp.environment);
  });

  afterAll(async () => {
    await w.stop();
    await smtp.stop();
  });

  beforeEach(async () => {
    await w.reset();
    await w.query(sql`DELETE FROM "user_mail_addresses" WHERE "user_id" <> ${SUBJECT}`);
    smtp.received.length = 0;
    smtp.answers.length = 0;
  });

  /** The one mail the double took, once it did. */
  async function mailed(count = 1) {
    await waitFor(
      'the mail',
      () => Promise.resolve(smtp.received.length),
      (n) => n >= count,
      10_000,
    );
    return smtp.received[count - 1] as NonNullable<(typeof smtp.received)[number]>;
  }

  describe('the status and the test — B-07', () => {
    it('records the address of the token and says it, to its owner only — S-05, S-36', async () => {
      const status = await w.http().get('/mail/status').set(w.auth()).expect(200);
      expect(status.body).toEqual({ configured: true, address: EMAIL, lastTestAt: null });
      const rows = await w.query<{ user_id: string; verified_by: string }>(
        sql`SELECT "user_id", "verified_by" FROM "user_mail_addresses" WHERE "user_id" = ${SUBJECT}`,
      );
      expect(rows).toEqual([{ user_id: SUBJECT, verified_by: 'identity-provider' }]);

      const other = await w.identity.accessToken({
        subject: 'auth|other',
        email: 'other@example.com',
      });
      const theirs = await w
        .http()
        .get('/mail/status')
        .set({ authorization: `Bearer ${other}` })
        .expect(200);
      expect(theirs.body.address).toBe('other@example.com');
      expect(JSON.stringify(status.body)).not.toContain('other@example.com');
    });

    it('writes the address once for a hundred requests that carry it — S-06', async () => {
      const fresh = await w.identity.accessToken({
        subject: 'auth|hundred',
        email: 'h@example.com',
      });
      const writes = () =>
        w.harness.log
          .withOp('mail.address.record')
          .filter((line) => line['userId'] === 'auth|hundred').length;
      for (let request = 0; request < 100; request += 1) {
        await w
          .http()
          .get('/mail/status')
          .set({ authorization: `Bearer ${fresh}` })
          .expect(200);
      }
      expect(writes()).toBe(1);
    });

    it('sends the caller a test in their language, then limits the next — S-37, S-38', async () => {
      await w
        .http()
        .post('/mail/test')
        .set(w.auth({ 'accept-language': 'pt-BR' }))
        .expect(202);
      const mail = await mailed();
      expect(mail.to).toEqual([EMAIL]);
      expect(mail.raw).toContain('Subject: Email de teste do remote-claude');
      expect(mail.raw).toMatch(/Content-Type: multipart\/alternative/);

      const again = await w.http().post('/mail/test').set(w.auth()).expect(429);
      expect(again.body.error.params).toMatchObject({ scope: 'testMail' });
      expect(Number(again.headers['retry-after'])).toBeGreaterThan(0);

      const status = await w.http().get('/mail/status').set(w.auth()).expect(200);
      expect(status.body.lastTestAt).not.toBeNull();
      const trail = await w.query<{ subject_label: string }>(
        sql`SELECT "subject_label" FROM "audit_events" WHERE "kind" = 'mail.testSent'`,
      );
      expect(trail).toEqual([{ subject_label: addressDigest(EMAIL) }]);
    });

    it('answers 409 for a user whose address was not kept, and 503 for a refusal — S-39', async () => {
      const lost = await w.identity.accessToken({
        subject: 'auth|lost',
        email: 'lost@example.com',
      });
      await w
        .http()
        .get('/mail/status')
        .set({ authorization: `Bearer ${lost}` })
        .expect(200);
      await w.query(sql`DELETE FROM "user_mail_addresses" WHERE "user_id" = 'auth|lost'`);
      const conflict = await w
        .http()
        .post('/mail/test')
        .set({ authorization: `Bearer ${lost}` })
        .expect(409);
      expect(conflict.body.error).toMatchObject({
        code: 'MAIL_NO_ADDRESS',
        messageKey: 'mail.error.noAddress',
      });

      const refused = await w.identity.accessToken({
        subject: 'auth|refused',
        email: 'refused@example.com',
      });
      smtp.answers.push({ code: 550, message: 'mailbox unavailable' });
      const failed = await w
        .http()
        .post('/mail/test')
        .set({ authorization: `Bearer ${refused}` })
        .expect(503);
      expect(failed.body.error).toMatchObject({
        code: 'SERVICE_UNAVAILABLE',
        messageKey: 'mail.error.sendFailed',
        params: { outcome: 'refused' },
      });
    });
  });

  describe('email.send — B-06', () => {
    const MAIL = workflowText(
      'Avisar por email',
      '  mail: { action: email.send, subject: "Run {{ run.id }}", body: "**Done** here", next: [{ goto: tell }] }\n  tell: { action: notify, message: ok }',
    );

    it('mails the owner, in both parts, and says it in the trail — S-18, S-19, S-35', async () => {
      const runId = await w.start(MAIL);
      const run = await w.settled(runId, 'succeeded');
      const mail = await mailed();

      expect(mail.from).toBe('workflows@remote-claude.test');
      expect(mail.to).toEqual([EMAIL]);
      expect(mail.raw).toContain(`Subject: Run ${runId}`);
      expect(mail.raw).toMatch(/multipart\/alternative/);
      expect(mail.raw).toContain('<strong>Done</strong>');
      expect(mail.raw).toContain('**Done** here');
      const output = run.steps.find((entry) => entry.step === 'mail')?.output;
      expect(mail.raw).toContain(`Message-ID: ${String(output?.['messageId'])}`);

      const trail = await w.query<{ details: Record<string, unknown> }>(
        sql`SELECT "details" FROM "audit_events" WHERE "kind" = 'workflow.delivered'`,
      );
      expect(trail[0]?.details).toMatchObject({
        channel: 'mail',
        to: addressDigest(EMAIL),
        outcome: 'accepted',
      });
      expect(JSON.stringify(trail)).not.toContain(EMAIL);
      expect(JSON.stringify(trail)).not.toContain('Done');
    });

    it('carries the run in the body and attached with includeContent — S-26', async () => {
      const runId = await w.start(
        workflowText(
          'Com conteúdo',
          '  mail: { action: email.send, subject: s, body: b, includeContent: true }',
        ),
      );
      await w.settled(runId, 'succeeded');
      const mail = await mailed();

      expect(mail.raw).toMatch(/multipart\/mixed/);
      expect(mail.raw).toMatch(/multipart\/alternative/);
      expect(mail.raw).toContain(`filename=run-${runId}.md`);
    });

    it('saves invalid a mail to someone else, marked at the field — S-20, S-21', async () => {
      const created = await w
        .http()
        .post('/workflows')
        .set(w.auth())
        .send({
          yaml: workflowText(
            'Para outro',
            '  mail: { action: email.send, to: someone@else.example, subject: s, body: b }',
          ),
        })
        .expect(201);
      expect(created.body.latest.head.valid).toBe(false);
      expect(created.body.latest.check.errors).toEqual([
        expect.objectContaining({
          path: 'steps.mail.to',
          messageKey: 'workflow.error.recipientNotVerified',
          params: { to: 'someone@else.example' },
        }),
      ]);
    });

    it('mails the address of the newest token, changed after the activation — S-22', async () => {
      const { id } = await w.activate(MAIL);
      const moved = await w.identity.accessToken({ subject: SUBJECT, email: 'moved@example.com' });
      // A token issued a second later says the new address.
      await new Promise((resolve) => setTimeout(resolve, 1_100));
      const newer = await w.identity.accessToken({ subject: SUBJECT, email: 'moved@example.com' });
      void moved;
      const run = await w
        .http()
        .post(`/workflows/${id}/runs`)
        .set({ authorization: `Bearer ${newer}` })
        .send({ inputs: {} })
        .expect(202);
      await w.settled(run.body.runId as string, 'succeeded');
      expect((await mailed()).to).toEqual(['moved@example.com']);

      // And back, for the tests after it.
      await new Promise((resolve) => setTimeout(resolve, 1_100));
      await w.http().get('/mail/status').set(w.auth()).expect(200);
    });

    it('fails a refusal at once with both remediations, and a retry delivers — S-33, S-34', async () => {
      smtp.answers.push({ code: 550, message: 'no such user' });
      const runId = await w.start(MAIL);
      const failed = await w.settled(runId, 'failed');
      const entry = failed.steps.find((step) => step.error !== null);
      expect(entry?.error).toMatchObject({
        kind: 'deliveryFailed',
        params: { channel: 'mail', outcome: 'refused' },
        remediations: ['retry', 'ignoreAndContinue', 'stop'],
      });
      expect(smtp.received).toHaveLength(0);

      await w
        .http()
        .post(`/workflow-runs/${runId}/remediations`)
        .set(w.auth())
        .send({ error: entry?.seq, action: 'retry' })
        .expect(202);
      await w.settled(runId, 'succeeded');
      expect(smtp.received).toHaveLength(1);
    });

    it('goes past a refused mail with ignoreAndContinue, the step skipped — S-33', async () => {
      smtp.answers.push({ code: 554, message: 'rejected' });
      const runId = await w.start(MAIL);
      const failed = await w.settled(runId, 'failed');
      const entry = failed.steps.find((step) => step.error !== null);

      await w
        .http()
        .post(`/workflow-runs/${runId}/remediations`)
        .set(w.auth())
        .send({ error: entry?.seq, action: 'ignoreAndContinue' })
        .expect(202);
      const after = await w.settled(runId, 'succeeded');
      expect(after.steps.filter((step) => step.step === 'mail').map((step) => step.status)).toEqual(
        ['failed', 'skipped'],
      );
      expect(after.steps.at(-1)?.step).toBe('tell');
      expect(smtp.received).toHaveLength(0);
    });
  });
});
