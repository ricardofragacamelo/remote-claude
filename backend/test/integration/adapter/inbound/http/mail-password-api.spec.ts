import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startSmtpDouble } from '../../../../support/mail/smtp-double';
import type { SmtpDouble } from '../../../../support/mail/smtp-double';
import { startWorkflowApp } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/** A mail server whose password file is not there (plan 37, S-13): the boot goes on, the rest says why. */
describe('the mail with its password file missing — plan 37, F1', () => {
  let smtp: SmtpDouble;
  let w: WorkflowApp;

  beforeAll(async () => {
    smtp = await startSmtpDouble();
    w = await startWorkflowApp({
      ...smtp.environment,
      RC_MAIL_SMTP_USER: 'mailer',
      RC_MAIL_SMTP_PASSWORD_FILE: '/nonexistent/remote-claude/smtp-password',
    });
  });

  afterAll(async () => {
    await w.stop();
    await smtp.stop();
  });

  it('boots, fails the mail check with the reason, and answers a test 503 — S-13, S-40', async () => {
    const report = await w.http().get('/diagnostics/health').set(w.auth()).expect(200);
    const items = report.body.items as { id: string; status: string; reason?: string }[];
    expect(items.find((item) => item.id === 'mail')).toMatchObject({
      status: 'fail',
      reason: 'HEALTH_MAIL_PASSWORD_UNREADABLE',
    });

    const test = await w.http().post('/mail/test').set(w.auth()).expect(503);
    expect(test.body.error).toMatchObject({ messageKey: 'mail.error.notConfigured' });
    expect(smtp.received).toEqual([]);
  });
});
