import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

/** An installation with no mail server (plan 37, F1): it boots, and says why nothing mails. */
describe('the mail switched off — plan 37, F1', () => {
  let w: WorkflowApp;

  beforeAll(async () => {
    w = await startWorkflowApp();
  });

  afterAll(async () => {
    await w.stop();
  });

  it('boots, says mail is off, and answers a test 503 — S-11, S-39', async () => {
    expect((await w.http().get('/mail/status').set(w.auth()).expect(200)).body).toMatchObject({
      configured: false,
    });
    const test = await w.http().post('/mail/test').set(w.auth()).expect(503);
    expect(test.body.error).toMatchObject({
      code: 'SERVICE_UNAVAILABLE',
      messageKey: 'mail.error.notConfigured',
    });
    expect(test.headers['retry-after']).toBeDefined();
  });

  it('saves a workflow that mails as invalid, with why — S-23', async () => {
    const created = await w
      .http()
      .post('/workflows')
      .set(w.auth())
      .send({
        yaml: workflowText('Sem email', '  mail: { action: email.send, subject: s, body: b }'),
      })
      .expect(201);
    expect(created.body.latest.head.valid).toBe(false);
    expect(created.body.latest.check.errors).toEqual([
      expect.objectContaining({
        path: 'steps.mail.action',
        messageKey: 'workflow.error.mailNotConfigured',
      }),
    ]);
  });

  it('says the mail check is neutral in the health report — S-40', async () => {
    const report = await w.http().get('/diagnostics/health').set(w.auth()).expect(200);
    const items = report.body.items as { id: string; status: string; messageKey: string }[];
    expect(items.find((item) => item.id === 'mail')).toMatchObject({
      status: 'skipped',
      messageKey: 'diagnostics.check.mailOff',
    });
  });
});
