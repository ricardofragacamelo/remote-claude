import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';

import { MailTooLargeError } from '@application/mail';
import { addressDigest, MailNotConfiguredError, MAIL_LIMITS } from '@domain/mail';
import type { MailMessage } from '@domain/mail';
import type { SmtpSettings } from '@infra/config/mail-environment';
import {
  failureOf,
  SMTP_TIMEOUTS,
  SmtpMailSender,
  UnconfiguredMailSender,
} from '@adapter/outbound/mail/smtp-mail.adapter';
import type { SmtpTransport } from '@adapter/outbound/mail/smtp-mail.adapter';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

const FILE_TEXT = 'smtp-fixture-value';

function passwordFile(content = `${FILE_TEXT}\n`): string {
  const file = path.join(mkdtempSync(path.join(tmpdir(), 'rc-mail-')), 'smtp-password');
  writeFileSync(file, content);
  return file;
}

const settings = (overrides: Partial<SmtpSettings> = {}): SmtpSettings => ({
  host: 'smtp.example.com',
  port: 587,
  security: 'starttls',
  user: null,
  passwordFile: null,
  from: 'Workflows <workflows@example.com>',
  ...overrides,
});

const message = (overrides: Partial<MailMessage> = {}): MailMessage => ({
  to: 'owner@example.com',
  messageId: '<m-1@example.com>',
  subject: 'Run done',
  text: '# Done',
  html: '<h1>Done</h1>',
  attachments: [{ name: 'run.md', contentType: 'text/markdown', bytes: new Uint8Array([35, 32]) }],
  ...overrides,
});

/** A transport that keeps what it was built with and given, and fails with [failure] when set. */
function transports(failure: unknown = null) {
  const built: Record<string, unknown>[] = [];
  const mails: Record<string, unknown>[] = [];
  let closed = 0;
  const factory = (options: object): SmtpTransport => {
    built.push(options as Record<string, unknown>);
    return {
      sendMail: (mail) => {
        mails.push(mail);
        return failure === null ? Promise.resolve({}) : Promise.reject(failure as Error);
      },
      close: () => {
        closed += 1;
      },
    };
  };
  return { factory, built, mails, closed: () => closed };
}

describe('the SMTP sender — plan 37, B-05, D-06', () => {
  it('requires STARTTLS, encrypts from the first byte, or goes in clear only as told', async () => {
    for (const [security, expected] of [
      ['starttls', { secure: false, requireTLS: true, ignoreTLS: false }],
      ['tls', { secure: true, requireTLS: false, ignoreTLS: false }],
      ['none', { secure: false, requireTLS: false, ignoreTLS: true }],
    ] as const) {
      const transport = transports();
      const sender = new SmtpMailSender(
        settings({ security }),
        new RecordingLogger().logger,
        transport.factory,
      );
      expect(await sender.send(message())).toEqual({ outcome: 'accepted' });
      expect(transport.built[0]).toMatchObject({
        host: 'smtp.example.com',
        port: 587,
        ...expected,
        connectionTimeout: SMTP_TIMEOUTS.connectionMs,
        greetingTimeout: SMTP_TIMEOUTS.greetingMs,
        socketTimeout: SMTP_TIMEOUTS.socketMs,
      });
      expect(transport.built[0]).not.toHaveProperty('auth');
      expect(transport.closed()).toBe(1);
    }
  });

  it('hands both parts, the attachment and the Message-ID over, reading no file or URL — S-18', async () => {
    const transport = transports();
    await new SmtpMailSender(settings(), new RecordingLogger().logger, transport.factory).send(
      message(),
    );

    expect(transport.mails[0]).toMatchObject({
      from: 'Workflows <workflows@example.com>',
      to: 'owner@example.com',
      messageId: '<m-1@example.com>',
      subject: 'Run done',
      text: '# Done',
      html: '<h1>Done</h1>',
      disableFileAccess: true,
      disableUrlAccess: true,
    });
    const attachments = transport.mails[0]?.['attachments'] as {
      filename: string;
      content: Buffer;
    }[];
    expect(attachments[0]?.filename).toBe('run.md');
    expect(attachments[0]?.content.toString()).toBe('# ');
  });

  it('logs the destination as a digest, the size and the code — never the subject or body — S-18', async () => {
    const recording = new RecordingLogger();
    await new SmtpMailSender(settings(), recording.logger, transports().factory).send(message());

    const [line] = recording.withOp('mail.send');
    expect(line).toMatchObject({
      to: addressDigest('owner@example.com'),
      outcome: 'accepted',
      code: 250,
    });
    expect(typeof line?.['bytes']).toBe('number');
    expect(JSON.stringify(recording.lines)).not.toMatch(/owner@example\.com|Run done|# Done/);
  });

  it('sends the subject on one line, whatever it was given — S-14', async () => {
    const transport = transports();
    await new SmtpMailSender(settings(), new RecordingLogger().logger, transport.factory).send(
      message({ subject: 'Done\r\nBcc: attacker@example.com' }),
    );
    expect(transport.mails[0]?.['subject']).toBe('Done Bcc: attacker@example.com');
  });

  it('refuses a mail over a ceiling before any connection — S-15', async () => {
    const transport = transports();
    const sender = new SmtpMailSender(settings(), new RecordingLogger().logger, transport.factory);
    await expect(
      sender.send(message({ text: 'a'.repeat(MAIL_LIMITS.bodyBytes + 1) })),
    ).rejects.toEqual(new MailTooLargeError('text'));
    expect(transport.built).toHaveLength(0);
  });

  it('logs in with the password of its file, read on each send — S-13', async () => {
    const file = passwordFile();
    const transport = transports();
    const recording = new RecordingLogger();
    const sender = new SmtpMailSender(
      settings({ user: 'mailer', passwordFile: file }),
      recording.logger,
      transport.factory,
    );
    expect(await sender.readiness()).toBe('ready');
    await sender.send(message());
    expect(transport.built[0]?.['auth']).toEqual({ user: 'mailer', pass: FILE_TEXT });

    writeFileSync(file, 'changed');
    await sender.send(message());
    expect(transport.built[1]?.['auth']).toEqual({ user: 'mailer', pass: 'changed' });
    expect(JSON.stringify(recording.lines)).not.toContain(FILE_TEXT);
  });

  it('is not configured while its password file does not read — S-13', async () => {
    const transport = transports();
    const sender = new SmtpMailSender(
      settings({ user: 'mailer', passwordFile: '/nonexistent/smtp-password' }),
      new RecordingLogger().logger,
      transport.factory,
    );
    expect(await sender.readiness()).toBe('passwordUnreadable');
    await expect(sender.send(message())).rejects.toBeInstanceOf(MailNotConfiguredError);
    expect(transport.built).toHaveLength(0);
  });

  it('says what a failure means for a retry — S-16', async () => {
    expect(failureOf({ responseCode: 550, code: 'EENVELOPE' })).toEqual({
      outcome: 'refused',
      code: 550,
    });
    expect(failureOf({ responseCode: 451 })).toEqual({ outcome: 'transient', code: 451 });
    expect(failureOf({ code: 'ETIMEDOUT' })).toEqual({ outcome: 'timeout', code: null });
    for (const code of ['ECONNECTION', 'EDNS', 'ESOCKET']) {
      expect(failureOf({ code })).toEqual({ outcome: 'unreachable', code: null });
    }
    for (const code of ['ETLS', 'EREQUIRETLS', 'EAUTH', 'ENOAUTH']) {
      expect(failureOf({ code })).toEqual({ outcome: 'refused', code: null });
    }
    expect(failureOf(new Error('odd'))).toEqual({ outcome: 'transient', code: null });
    expect(failureOf(null)).toEqual({ outcome: 'transient', code: null });

    const transport = transports({ responseCode: 554 });
    const recording = new RecordingLogger();
    expect(
      await new SmtpMailSender(settings(), recording.logger, transport.factory).send(message()),
    ).toEqual({ outcome: 'refused', code: 554 });
    expect(recording.withOp('mail.send')[0]).toMatchObject({ outcome: 'refused', code: 554 });
    expect(transport.closed()).toBe(1);
  });

  it('makes a Message-ID on the domain of the sender', () => {
    const logger = new RecordingLogger().logger;
    expect(new SmtpMailSender(settings(), logger).messageId('01J')).toBe('<01J@example.com>');
    expect(new SmtpMailSender(settings({ from: 'no-domain' }), logger).messageId('x')).toBe(
      '<x@remote-claude.local>',
    );
  });
});

describe('the sender with no server — S-11', () => {
  it('answers every mail SERVICE_UNAVAILABLE, and says it is off', async () => {
    const sender = new UnconfiguredMailSender();
    expect(sender.configured).toBe(false);
    expect(await sender.readiness()).toBe('off');
    expect(sender.messageId('a')).toBe('<a@remote-claude.local>');
    await expect(sender.send()).rejects.toBeInstanceOf(MailNotConfiguredError);
  });
});
