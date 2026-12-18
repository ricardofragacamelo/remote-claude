import { beforeEach, describe, expect, it } from 'vitest';

import { DeliveryLedger, EmailSendAction, RunMarkdown } from '@application/workflow';
import type { ActionContext, WorkflowTrailEntry } from '@application/workflow';
import { addressDigest } from '@domain/mail';
import { DocumentTranslator } from '@shared/i18n/document-translator';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryWorkflowDeliveries } from '../../../support/fakes/in-memory-mail';
import { SequentialIds } from '../../../support/fakes/sequential-ids';
import { context, run } from '../../../support/workflow/action-context';
import { FakeWorkflowMail, OWNER_ADDRESS } from '../../../support/workflow/fake-workflow-mail';

const NOW = new Date('2026-12-18T10:00:00.000Z');

let mail: FakeWorkflowMail;
let store: InMemoryWorkflowDeliveries;
let trail: WorkflowTrailEntry[];
let reports: { language: string }[];

beforeEach(() => {
  mail = new FakeWorkflowMail();
  store = new InMemoryWorkflowDeliveries();
  trail = [];
  reports = [];
});

function action(): EmailSendAction {
  const runs = {
    of: (_run: unknown, language: string) => {
      reports.push({ language });
      return Promise.resolve('# Run report');
    },
  } as unknown as RunMarkdown;
  return new EmailSendAction({
    mail,
    ledger: new DeliveryLedger({
      store,
      ids: new SequentialIds(),
      now: () => NOW,
      sleep: () => Promise.resolve(),
      instance: 'p',
    }),
    runs,
    text: new DocumentTranslator(),
    trail: { record: (entry) => Promise.resolve(void trail.push(entry)) },
    clock: new FixedClock(NOW),
  });
}

function mailContext(
  fields: Record<string, unknown>,
  overrides: Partial<ActionContext> = {},
): ActionContext {
  const built = context(
    { subject: 'Done: {{ run.id }}', body: '**All** good', ...fields },
    overrides,
  );
  return { ...built, step: { ...built.step, name: 'mail', action: 'email.send' } };
}

describe('email.send — plan 37, B-06', () => {
  it('mails the owner the body, a footer, and answers the Message-ID — S-19', async () => {
    const outcome = await action().start(mailContext({}));

    expect(outcome).toEqual({ kind: 'succeeded', output: { messageId: '<m-1@example.com>' } });
    expect(mail.sent).toHaveLength(1);
    expect(mail.sent[0]).toMatchObject({
      to: OWNER_ADDRESS,
      messageId: '<m-1@example.com>',
      subject: 'Done: run-1',
      attachments: [],
    });
    expect(mail.sent[0]?.markdown).toMatch(/^\*\*All\*\* good\n\n---\n\n_.+run\\-1.+_$/);
    expect(action().redoAfterRestart).toBe(true);
  });

  it('writes the footer in the language of the run, and in en without one — S-27', async () => {
    await action().start(mailContext({}, { run: run({ locale: 'pt-BR' }) }));
    await action().start(mailContext({}, { run: run({ id: 'run-2', locale: null }) }));

    expect(mail.sent[0]?.markdown).toContain('Enviado pelo workflow');
    expect(mail.sent[1]?.markdown).toContain('Sent by the workflow');
  });

  it('uses the default subject when the written one is empty', async () => {
    await action().start(mailContext({ subject: '   ' }));
    expect(mail.sent[0]?.subject).toMatch(/run-1$/);
  });

  it('includes the run in the body and as an attachment with includeContent — S-26', async () => {
    await action().start(mailContext({ includeContent: true }, { run: run({ locale: 'pt-BR' }) }));

    const sent = mail.sent[0];
    expect(sent?.markdown.split('\n\n---\n\n').slice(0, 2)).toEqual([
      '**All** good',
      '# Run report',
    ]);
    expect(sent?.attachments).toEqual([
      {
        name: 'run-run-1.md',
        contentType: 'text/markdown; charset=utf-8',
        bytes: new TextEncoder().encode('# Run report'),
      },
    ]);
    expect(reports).toEqual([{ language: 'pt-BR' }]);
  });

  it('sends nothing when the owner is no longer the recipient, or mail is off — S-22, S-23', async () => {
    const refused = {
      kind: 'failed',
      error: { kind: 'deliveryFailed', params: { channel: 'mail', outcome: 'refusedByPolicy' } },
    };
    expect(await action().start(mailContext({ to: 'old@example.com' }))).toEqual(refused);
    mail.addresses.set('user-1', null);
    mail.addresses.set(run().userId, null);
    expect(await action().start(mailContext({}))).toEqual(refused);
    mail.on = false;
    expect(await action().start(mailContext({}))).toEqual(refused);

    expect(mail.sent).toEqual([]);
    expect(trail.map((entry) => entry.details['outcome'])).toEqual([
      'refusedByPolicy',
      'refusedByPolicy',
      'refusedByPolicy',
    ]);
  });

  it('goes to the address written out when it is the owner’s — S-20', async () => {
    await action().start(mailContext({ to: OWNER_ADDRESS.toUpperCase() }));
    expect(mail.sent[0]?.to).toBe(OWNER_ADDRESS);
  });

  it('fails with deliveryFailed, the channel and the outcome — S-32, S-34', async () => {
    mail.answers.push({ outcome: 'refused', retryable: false });
    expect(await action().start(mailContext({}))).toEqual({
      kind: 'failed',
      error: { kind: 'deliveryFailed', params: { channel: 'mail', outcome: 'refused' } },
    });
  });

  it('answers a delivery already sent without sending it again — S-28', async () => {
    await action().start(mailContext({}));
    expect(await action().start(mailContext({}))).toEqual({
      kind: 'succeeded',
      output: { messageId: '<m-1@example.com>' },
    });
    expect(mail.sent).toHaveLength(1);
    expect(trail.map((entry) => entry.details['outcome'])).toEqual(['accepted', 'already']);
  });

  it('keys the delivery by run, batch, step, visit and channel — S-29', async () => {
    const send = action();
    await send.start(mailContext({}, { visit: 1, item: 2 }));
    await send.start(mailContext({}, { visit: 2, item: 2 }));
    expect([...store.rows.values()].map((row) => row.key)).toEqual([
      { runId: 'run-1', item: 2, step: 'mail', visit: 1, channel: 'mail' },
      { runId: 'run-1', item: 2, step: 'mail', visit: 2, channel: 'mail' },
    ]);
  });

  it('says every delivery in the trail, the address as a digest, never the mail — S-35', async () => {
    await action().start(mailContext({ includeContent: true }));

    expect(trail).toEqual([
      {
        userId: run().userId,
        kind: 'workflow.delivered',
        subjectId: 'run-1',
        subjectLabel: run().workflowName,
        details: {
          channel: 'mail',
          step: 'mail',
          visit: 1,
          to: addressDigest(OWNER_ADDRESS),
          bytes: expect.any(Number) as unknown as number,
          attempts: 1,
          outcome: 'accepted',
        },
        at: NOW,
      },
    ]);
    expect(Number(trail[0]?.details['bytes'])).toBeGreaterThan(20);
    expect(JSON.stringify(trail)).not.toMatch(/All\*\* good|Run report|owner@example\.com/);
  });

  it('marks a resent delivery in the trail — S-30', async () => {
    store.leftSending(
      { runId: 'run-1', item: null, step: 'mail', visit: 1, channel: 'mail' },
      '<left@example.com>',
    );
    expect(await action().start(mailContext({}))).toEqual({
      kind: 'succeeded',
      output: { messageId: '<left@example.com>' },
    });
    expect(mail.sent[0]?.messageId).toBe('<left@example.com>');
    expect(trail[0]?.details['outcome']).toBe('resent');
  });
});
