import { expect, test } from '@playwright/test';
import type { Locator, Page } from '@playwright/test';
import type { WorkflowDetailPayload } from '@remote-claude/contracts';

import { callApi } from '../fixtures/api';
import { openSignedIn } from '../fixtures/auth';
import {
  callsReceived,
  forgetCalls,
  forgetMails,
  mailParts,
  mailServer,
  mailsReceived,
  receiverAnswers,
  receiverOrigin,
  scheduleComesDue,
} from '../fixtures/delivery';
import type { ReceivedMail } from '../fixtures/delivery';
import { workbenchSuite } from '../fixtures/folder-tree';
import { workbenchAddress } from '../fixtures/workbench';
import {
  activeWorkflow,
  createWorkflow,
  onlyRunOnce,
  readRun,
  runsOf,
  said,
  startRun,
  withNoWorkflows,
  workflowRow,
  workflowText,
} from '../fixtures/workflows';
import { scenario } from '../scenarios';

/**
 * The mail, the webhook and the schedule of the workflows, through the browser (plan 37, F5, B-19):
 * against the doubles the stack puts beside the product (B-18) — the SMTP server and the receiver the
 * scripted backend serves on loopback, and the door that writes a scheduled time in the past (D-18) —,
 * with nothing leaving the machine and no clock waited for.
 *
 * The workflows come in through the API, as plan 32's suite saves them (no editor); what is under test
 * is what crossed to the doubles and what the screens say of it. Serial, with no workflow, no mail and
 * no call before each test.
 */
test.describe.configure({ mode: 'serial' });

const delivery = scenario('workflow-mail-webhook-schedule');
const expected = delivery.expect as {
  address: string;
  mail: {
    path: string;
    on: string;
    testSend: string;
    testWait: string;
    testSent: string;
    testRateLimited: string;
    testSubject: string;
  };
  webhook: {
    path: string;
    caption: string;
    label: string;
    pathPrefix: string;
    header: string;
    secret: string;
  };
  invalid: { why: string; contentWithoutOptIn: string; webhookNotAllowed: string };
  run: {
    succeeded: string;
    failed: string;
    errorsTab: string;
    refused: string;
    retry: string;
    ignoreAndContinue: string;
  };
  schedule: {
    screen: string;
    column: string;
    last: string;
    neverFired: string;
    missed: string;
    missedTitle: string;
    backendDown: string;
  };
  centre: { button: string; title: string; list: string; backendDown: string };
};

const suite = workbenchSuite(delivery.user);
withNoWorkflows(suite.user);

test.beforeEach(async () => {
  await forgetMails();
  await forgetCalls();
});

/** The run [runId] on its screen. */
async function theRun(page: Page, runId: string, signedIn = false): Promise<void> {
  if (signedIn) {
    await page.goto(`/workflows/runs/${runId}`);
  } else {
    await openSignedIn(page, delivery.user, `/workflows/runs/${runId}`);
  }
}

/** The state of the run on its screen. */
function statusOf(page: Page): Locator {
  return page.getByRole('definition').first();
}

/** The Errors tab of the run on screen, opened. */
async function theErrors(page: Page): Promise<Locator> {
  await page.getByRole('tab', { name: expected.run.errorsTab }).click();
  return page.getByRole('tabpanel', { name: expected.run.errorsTab });
}

/** [text] turned on and run by hand, on its screen until it says [status]. */
async function ranOnScreen(
  page: Page,
  text: string,
  status: string,
): Promise<{ workflowId: string; runId: string }> {
  const workflow = await activeWorkflow(suite.user(), text);
  const runId = await startRun(suite.user(), workflow.id);
  await theRun(page, runId);
  await expect(statusOf(page)).toHaveText(status, { timeout: 30_000 });
  return { workflowId: workflow.id, runId };
}

/** The one mail the double took, once it did. */
async function theOnlyMail(): Promise<ReceivedMail> {
  await expect.poll(async () => (await mailsReceived()).length, { timeout: 30_000 }).toBe(1);
  const [mail] = await mailsReceived();
  return mail as ReceivedMail;
}

/** The reasons of the times [workflowId] missed, newest first, as `GET /workflows/:id` says them. */
async function missedReasons(workflowId: string): Promise<readonly string[] | undefined> {
  const response = await callApi(suite.user(), `/workflows/${workflowId}`);
  const detail = (await response.json()) as WorkflowDetailPayload;
  return detail.schedule?.missed.map((miss) => miss.reason);
}

/** The errors a saved version has, as the list says them: "See errors" on its row, in a dialog. */
async function theErrorsOf(page: Page, name: string): Promise<Locator> {
  await openSignedIn(page, delivery.user, '/workflows');
  await workflowRow(page, name).getByRole('button', { name: expected.invalid.why }).click();
  return page.getByRole('dialog');
}

test('S-104 — the test email reaches the double with the address of the realm, and a second one within 30 s is told to wait', async ({
  page,
}) => {
  await openSignedIn(page, delivery.user, expected.mail.path);
  await expect(
    page.locator('#setting-mailState').getByText(expected.mail.on, { exact: true }),
  ).toBeVisible();
  await expect(
    page.locator('#setting-mailAddress').getByText(expected.address, { exact: true }),
  ).toBeVisible();

  await page.getByRole('button', { name: expected.mail.testSend, exact: true }).click();
  const sent = said(expected.mail.testSent, { address: expected.address });
  await expect(page.getByRole('status').filter({ hasText: sent })).toHaveText(sent);
  // The button holds, saying for how long.
  await expect(
    page.getByRole('button', { name: new RegExp(expected.mail.testWait) }),
  ).toBeDisabled();

  const mail = await theOnlyMail();
  expect(mail.to).toEqual([expected.address]);
  expect(mail.raw).toContain(expected.mail.testSubject);

  // A page that forgot the first asks again at once: the server refuses, and the wait is said.
  await page.reload();
  await page.getByRole('button', { name: expected.mail.testSend, exact: true }).click();
  await expect(page.getByRole('alert')).toHaveText(new RegExp(expected.mail.testRateLimited));
  expect(await mailsReceived()).toHaveLength(1);
});

test('S-105 — a run mailed with include content: the HTML sanitised, the text part and the run attached', async ({
  page,
}) => {
  const { runId } = await ranOnScreen(page, workflowText('mail-the-run'), expected.run.succeeded);

  const mail = await theOnlyMail();
  expect(mail.to).toEqual([expected.address]);
  expect(mail.raw).toContain(`Subject: Run ${runId}`);
  expect(mail.raw).toMatch(/multipart\/mixed/i);
  expect(mail.raw).toMatch(/multipart\/alternative/i);

  const parts = mailParts(mail.raw);
  const html = parts.find((part) => part.headers.includes('content-type: text/html'));
  const text = parts.find((part) => part.headers.includes('content-type: text/plain'));
  const attached = parts.find((part) => part.headers.includes(`run-${runId.toLowerCase()}.md`));
  expect(html?.body).toContain('<strong>Done</strong>');
  expect(html?.body).toContain('href="https://example.com/notes"');
  expect(html?.body).not.toMatch(/<script/i);
  expect(text?.body).toContain('Done');
  expect(attached?.body).toMatch(/^# Run of /m);
});

test('S-106 — a summary of a session mailed without include content is saved invalid, with the reason', async ({
  page,
}) => {
  const folder = suite.tree().gamma;
  const workflow = await createWorkflow(suite.user(), workflowText('mail-unopted-summary', folder));

  const errors = await theErrorsOf(page, workflow.name);
  await expect(
    errors.getByText(expected.invalid.contentWithoutOptIn, { exact: false }),
  ).toBeVisible();
  expect(await mailsReceived()).toHaveLength(0);
});

test('S-107 — a refused mail fails the step with both remediations: retried once the server takes mail again, and in another run ignored and gone past', async ({
  page,
}) => {
  await mailServer('refuse');
  const { workflowId } = await ranOnScreen(page, workflowText('mail-the-run'), expected.run.failed);

  const errors = await theErrors(page);
  await expect(errors.getByTestId('delivery-failure')).toHaveText(expected.run.refused);
  await expect(errors.getByRole('button', { name: expected.run.ignoreAndContinue })).toBeVisible();
  expect(await mailsReceived()).toHaveLength(0);

  await mailServer('accept');
  await errors.getByRole('button', { name: expected.run.retry, exact: true }).click();
  await expect(statusOf(page)).toHaveText(expected.run.succeeded, { timeout: 30_000 });
  expect((await theOnlyMail()).to).toEqual([expected.address]);

  // Another run, refused again, goes past the mail: the step skipped, nothing sent, the notice given.
  await forgetMails();
  await mailServer('refuse');
  const second = await startRun(suite.user(), workflowId);
  await theRun(page, second, true);
  await expect(statusOf(page)).toHaveText(expected.run.failed, { timeout: 30_000 });
  await (
    await theErrors(page)
  )
    .getByRole('button', { name: expected.run.ignoreAndContinue })
    .click();
  await expect(statusOf(page)).toHaveText(expected.run.succeeded, { timeout: 30_000 });

  const run = await readRun(suite.user(), second);
  expect(run.steps.filter((step) => step.step === 'mail').map((step) => step.status)).toEqual([
    'failed',
    'skipped',
  ]);
  expect(run.steps.at(-1)?.step).toBe('tell');
  expect(await mailsReceived()).toHaveLength(0);
});

test('S-108 — a call carries its body, the secret header and the Idempotency-Key; a redirect inside the list is followed, one outside it is the answer', async ({
  page,
}) => {
  const origin = await receiverOrigin();
  const text = workflowText('call-the-receiver').replaceAll('__WEBHOOK__', origin);

  // Moved within the entry: followed, and the header goes along — the same origin.
  await receiverAnswers(
    { status: 302, headers: { location: `${expected.webhook.pathPrefix}moved` } },
    { status: 200, body: '{"ok":true}' },
  );
  const { workflowId, runId } = await ranOnScreen(page, text, expected.run.succeeded);

  const calls = await callsReceived();
  expect(calls.map((call) => call.path)).toEqual(['/hooks/build', '/hooks/moved']);
  const [first] = calls;
  expect(first?.method).toBe('POST');
  expect(JSON.parse(String(first?.body))).toEqual({ run: runId });
  expect(first?.headers[expected.webhook.header.toLowerCase()]).toBe(expected.webhook.secret);
  expect(String(first?.headers['idempotency-key'])).toMatch(new RegExp(`^${runId}-0-hook-\\d+$`));
  expect(calls[1]?.headers[expected.webhook.header.toLowerCase()]).toBe(expected.webhook.secret);
  const hook = (await readRun(suite.user(), runId)).steps.find((step) => step.step === 'hook');
  expect(hook?.output).toMatchObject({ status: 200, ok: true });

  // Moved out of the entry: not followed — the redirect is the answer the step gives.
  await forgetCalls();
  await receiverAnswers({ status: 302, headers: { location: `${origin}/elsewhere` } });
  const second = await startRun(suite.user(), workflowId);
  await expect
    .poll(async () => (await readRun(suite.user(), second)).status, { timeout: 30_000 })
    .toBe('succeeded');
  expect((await callsReceived()).map((call) => call.path)).toEqual(['/hooks/build']);
  const answered = (await readRun(suite.user(), second)).steps.find((step) => step.step === 'hook');
  expect(answered?.output).toMatchObject({
    status: 302,
    ok: false,
    location: `${origin}/elsewhere`,
  });
});

test('S-109 — a call outside the allowlist is saved invalid, and Webhooks lists the entry without a header value', async ({
  page,
}) => {
  const workflow = await createWorkflow(suite.user(), workflowText('call-outside'));
  const errors = await theErrorsOf(page, workflow.name);
  await expect(
    errors.getByText(expected.invalid.webhookNotAllowed, { exact: false }),
  ).toBeVisible();

  await page.goto(expected.webhook.path);
  const list = page.getByRole('list', { name: expected.webhook.caption });
  const entry = list.getByTestId('webhook-entry').filter({ hasText: expected.webhook.label });
  await expect(entry).toBeVisible();
  await expect(entry).toContainText(await receiverOrigin());
  await expect(entry).toContainText(expected.webhook.pathPrefix);
  await expect(entry).toContainText(expected.webhook.header);
  expect(await page.content()).not.toContain(expected.webhook.secret);
  expect(await callsReceived()).toHaveLength(0);
});

test('S-110 — a scheduled time written in the past fires one run, by the schedule, however many passes follow', async ({
  page,
}) => {
  const workflow = await activeWorkflow(suite.user(), workflowText('every-morning'));
  const firedAt = await scheduleComesDue(workflow.id);

  const run = await onlyRunOnce(suite.user(), workflow.id, 'succeeded');
  expect(run.trigger).toMatchObject({ on: 'schedule', data: { firedAt } });
  // The job looks every second: three more passes, and still the one run.
  await page.waitForTimeout(3_500);
  expect(await runsOf(suite.user(), workflow.id)).toHaveLength(1);

  await openSignedIn(page, delivery.user, '/workflows');
  const row = workflowRow(page, workflow.name);
  await expect(row.getByTestId('schedule-next')).toBeVisible();
  await expect(row.getByText(new RegExp(expected.schedule.last))).toBeVisible();
});

test('S-111 — a time that passed with the server off is missed, with its reason, on the screen and in the centre', async ({
  page,
}) => {
  const workflow = await activeWorkflow(suite.user(), workflowText('every-morning'));
  await scheduleComesDue(workflow.id, true);

  await expect.poll(() => missedReasons(workflow.id), { timeout: 30_000 }).toEqual(['backendDown']);
  expect(await runsOf(suite.user(), workflow.id)).toHaveLength(0);

  await openSignedIn(page, delivery.user, '/workflows');
  const row = workflowRow(page, workflow.name);
  await expect(row.getByText(expected.schedule.neverFired)).toBeVisible();
  await row.getByRole('button', { name: expected.schedule.missed }).click();
  const missed = page.getByRole('dialog', { name: expected.schedule.missedTitle });
  await expect(
    missed.getByRole('list', { name: expected.schedule.missedTitle }).getByRole('listitem'),
  ).toHaveCount(1);
  await expect(missed.getByText(expected.schedule.backendDown)).toBeVisible();
  await page.keyboard.press('Escape');

  // The centre, from the bell of the status bar of the workbench, on a folder of the person.
  const folder = suite.tree().gamma;
  await suite.openTab(folder);
  await page.goto(workbenchAddress(folder));
  await page.getByRole('button', { name: new RegExp(expected.centre.button) }).click();
  const centre = page.getByRole('dialog', { name: expected.centre.title });
  await expect(
    centre
      .getByRole('list', { name: expected.centre.list })
      .getByText(expected.centre.backendDown, { exact: false }),
  ).toBeVisible();
});
