import { describe, expect, it } from 'vitest';

import type { StoredRun } from '@application/workflow';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { settle } from '../../../support/workflow/engine-harness';
import { mailHarness } from '../../../support/workflow/mail-harness';

function flow(steps: string): string {
  return `format: remote-claude/workflow@1\nname: Mandar\ntrigger: { on: manual }\nsteps:\n${steps}\n`;
}

const MAIL_THEN_TELL = flow(
  '  mail: { action: email.send, subject: "Feito", body: "**ok**", next: [{ goto: tell }] }\n  tell: { action: notify, message: m }',
);

function errorOf(run: StoredRun) {
  return run.steps.find((entry) => entry.error !== null)?.error ?? null;
}

const unreachable = { outcome: 'unreachable', retryable: true } as const;

/** `email.send` inside the engine (plan 37, B-06). */
describe('a run that mails', () => {
  it('mails the owner, in the language of the click, and goes on — S-19, S-27', async () => {
    const mail = mailHarness();
    const run = await mail.read(await mail.run(MAIL_THEN_TELL));

    expect(run.status).toBe('succeeded');
    expect(run.locale).toBe('pt-BR');
    expect(run.steps.find((entry) => entry.step === 'mail')?.output).toEqual({
      messageId: '<m-1@example.com>',
    });
    expect(mail.mail.sent[0]?.markdown).toContain('Enviado pelo workflow «Mandar»');
    expect(mail.engine.notify.count('tell')).toBe(1);
  });

  it('writes the language of the activation on a run nobody started by hand — S-27, D-28', async () => {
    const mail = mailHarness();
    const workflow = await mail.definitions.create(WORKFLOW_OWNER, MAIL_THEN_TELL);
    await mail.definitions.activate(
      workflow.id,
      WORKFLOW_OWNER,
      1,
      workflow.latest.contentHash,
      'pt-BR',
    );
    const entry = mail.index.entry(workflow.id);
    expect(entry?.locale).toBe('pt-BR');

    const admitted = await mail.admission.admit(
      entry as NonNullable<typeof entry>,
      { on: 'manual', eventId: 'e-1', userId: WORKFLOW_OWNER, depth: 0, data: {} },
      null,
    );
    const runId = admitted.kind === 'created' ? admitted.runId : '';
    expect((await mail.read(runId)).locale).toBe('pt-BR');

    const plain = await mail.definitions.create(
      WORKFLOW_OWNER,
      MAIL_THEN_TELL.replace('Mandar', 'Outro'),
    );
    await mail.definitions.activate(plain.id, WORKFLOW_OWNER, 1, plain.latest.contentHash);
    expect(mail.index.entry(plain.id)?.locale).toBeNull();
  });

  it('mails again on a new visit of the step, under another key — S-29', async () => {
    const mail = mailHarness();
    await mail.run(
      flow(
        '  mail: { action: email.send, subject: s, body: b, maxVisits: 2, next: [{ goto: mail }], onExhausted: { goto: tell } }\n  tell: { action: notify, message: m }',
      ),
    );

    expect(mail.mail.sent.map((sent) => sent.messageId)).toEqual([
      '<m-1@example.com>',
      '<m-2@example.com>',
    ]);
    expect([...mail.deliveries.rows.values()].map((row) => row.key.visit)).toEqual([1, 2]);
  });

  it('fails with deliveryFailed, retry and ignoreAndContinue, after the attempts — S-32', async () => {
    const mail = mailHarness();
    mail.mail.answers.push(unreachable, unreachable, unreachable);
    const run = await mail.read(await mail.run(MAIL_THEN_TELL));

    expect(run.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({
      kind: 'deliveryFailed',
      params: { channel: 'mail', outcome: 'unreachable' },
      remediations: ['retry', 'ignoreAndContinue', 'stop'],
      open: true,
    });
    expect(mail.mail.sent).toHaveLength(3);
  });

  it('delivers on retry once the server is back, with the same Message-ID — S-33', async () => {
    const mail = mailHarness();
    mail.mail.answers.push(unreachable, unreachable, unreachable);
    const runId = await mail.run(MAIL_THEN_TELL);
    const failed = await mail.read(runId);

    await mail.engine.remediations.apply({
      runId,
      userId: WORKFLOW_OWNER,
      error:
        errorOf(failed) === null
          ? 0
          : (failed.steps.find((entry) => entry.error !== null)?.seq as number),
      action: 'retry',
      from: 'web',
    });
    await settle();
    const after = await mail.read(runId);

    expect(after.status).toBe('succeeded');
    expect(mail.mail.sent.map((sent) => sent.messageId)).toEqual(
      Array(4).fill('<m-1@example.com>'),
    );
    expect(mail.engine.notify.count('tell')).toBe(1);
  });

  it('goes past a delivery a person chose to ignore, the step skipped with why — S-33, D-17', async () => {
    const mail = mailHarness();
    mail.mail.answers.push({ outcome: 'refused', retryable: false });
    const runId = await mail.run(MAIL_THEN_TELL);
    const seq = (await mail.read(runId)).steps.find((entry) => entry.error !== null)?.seq as number;

    await mail.engine.remediations.apply({
      runId,
      userId: WORKFLOW_OWNER,
      error: seq,
      action: 'ignoreAndContinue',
      from: 'mobile',
    });
    await settle();
    const after = await mail.read(runId);
    const mails = after.steps.filter((entry) => entry.step === 'mail');

    expect(after.status).toBe('succeeded');
    expect(mails.map((entry) => entry.status)).toEqual(['failed', 'skipped']);
    expect(mails[1]?.output).toEqual({ ignored: 'deliveryFailed' });
    expect(mail.mail.sent).toHaveLength(1);
    expect(mail.engine.notify.count('tell')).toBe(1);
    expect(mail.trail.find((entry) => entry.kind === 'workflow.remediated')?.details).toMatchObject(
      {
        action: 'ignoreAndContinue',
        error: 'deliveryFailed',
      },
    );
  });
});

describe('a mail left uncertain by a crash — D-16', () => {
  /** A run whose `email.send` was `running` when the process stopped, its delivery `sending`. */
  async function crashedWhileSending(resendCount = 0) {
    const mail = mailHarness();
    let release: () => void = () => undefined;
    mail.mail.answers.push(new Error('never answered'));
    // The first process stops while the mail is on the wire: nothing after the call is written.
    const hanging = new Promise<void>((resolve) => {
      release = resolve;
    });
    const send = mail.mail.send.bind(mail.mail);
    mail.mail.send = async (message) => {
      // The server took it; the process stopped before it heard so.
      mail.mail.sent.push(message);
      await hanging;
      return send(message);
    };
    const workflowId = await mail.active(MAIL_THEN_TELL);
    const started = await mail.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web', 'en');
    const runId = started.runId as string;
    void mail.engine.executor.advance(runId).catch(() => undefined);
    await settle();
    expect((await mail.read(runId)).steps.at(-1)?.status).toBe('running');
    const row = [...mail.deliveries.rows.values()][0];
    expect(row).toMatchObject({ status: 'sending', resendCount: 0 });
    if (resendCount > 0 && row !== undefined) {
      mail.deliveries.rows.set(row.id, { ...row, resendCount });
    }
    mail.mail.send = send;
    mail.mail.answers.length = 0;
    void release;
    return { mail, runId };
  }

  it('resends it once at the next boot, with the same Message-ID, and the run goes on — S-30', async () => {
    const { mail, runId } = await crashedWhileSending();
    const next = mail.restart();

    expect(await next.recovery.recover()).toEqual({ resumed: 1, waiting: 0, interrupted: 0 });
    await settle();
    const run = await mail.read(runId);

    expect(run.status).toBe('succeeded');
    expect(mail.mail.sent.map((sent) => sent.messageId)).toEqual([
      '<m-1@example.com>',
      '<m-1@example.com>',
    ]);
    expect([...mail.deliveries.rows.values()][0]).toMatchObject({ status: 'sent', resendCount: 1 });
    expect(
      mail.trail.find((entry) => entry.kind === 'workflow.delivered')?.details['outcome'],
    ).toBe('resent');
  });

  it('stops at deliveryFailed unknown when it was resent already, sending no third — S-126', async () => {
    const { mail, runId } = await crashedWhileSending(1);
    const before = mail.mail.sent.length;

    await mail.restart().recovery.recover();
    await settle();
    const run = await mail.read(runId);

    expect(mail.mail.sent).toHaveLength(before);
    expect(run.status).toBe('failed');
    expect(errorOf(run)).toMatchObject({
      kind: 'deliveryFailed',
      params: { channel: 'mail', outcome: 'unknown' },
      remediations: ['retry', 'ignoreAndContinue', 'stop'],
    });
  });

  it('interrupts a step that is not safe to act on again, as before', async () => {
    const mail = mailHarness();
    mail.engine.notify.on('tell', () => new Promise(() => undefined));
    const workflowId = await mail.active(flow('  tell: { action: notify, message: m }'));
    const started = await mail.manual.start(workflowId, WORKFLOW_OWNER, {}, 'web');
    void mail.engine.executor.advance(started.runId as string);
    await settle();

    expect(await mail.restart().recovery.recover()).toEqual({
      resumed: 0,
      waiting: 0,
      interrupted: 1,
    });
  });
});
