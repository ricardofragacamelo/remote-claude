import { readFile } from 'node:fs/promises';

import nodemailer from 'nodemailer';
import type SMTPTransport from 'nodemailer/lib/smtp-transport';

import type { MailSender, MailSendResult } from '@application/mail';
import { MailTooLargeError } from '@application/mail';
import type { MailFailure, MailMessage } from '@domain/mail';
import {
  addressDigest,
  MailNotConfiguredError,
  mailOversize,
  mailSize,
  plainSubject,
} from '@domain/mail';
import type { SmtpSettings } from '@infra/config/mail-environment';
import type { Logger } from '@shared/logging/logger';

/** How long a connection, the server's greeting and a quiet socket may take. */
export const SMTP_TIMEOUTS = {
  connectionMs: 10_000,
  greetingMs: 10_000,
  socketMs: 30_000,
} as const;

/** What sends one mail — `nodemailer`'s transport, or a double of it in a unit test. */
export interface SmtpTransport {
  sendMail(mail: Record<string, unknown>): Promise<unknown>;
  close(): void;
}

/** Builds the transport for one mail, with the password read just before it. */
export type SmtpTransportFactory = (options: SMTPTransport.Options) => SmtpTransport;

const nodemailerTransport: SmtpTransportFactory = (options) =>
  nodemailer.createTransport(options) as unknown as SmtpTransport;

/** Where the health report stands on the mail (plan 37, B-07). */
export type MailReadiness = 'off' | 'ready' | 'passwordUnreadable';

/** The codes of a connection that never reached a server — tried again by the policy. */
const UNREACHABLE: ReadonlySet<string> = new Set(['ECONNECTION', 'EDNS', 'ESOCKET']);

/** The codes no second attempt changes: TLS refused or not offered, a login refused. */
const REFUSED: ReadonlySet<string> = new Set(['ETLS', 'EREQUIRETLS', 'EAUTH', 'ENOAUTH']);

/**
 * What a failure of `nodemailer` means for a retry (S-16): a `5xx` reply is `refused`; a `4xx` is
 * `transient`; no connection is `unreachable`; the clock is `timeout`; TLS or a login refused is
 * `refused`; anything else is `transient`.
 */
export function failureOf(error: unknown): { outcome: MailFailure; code: number | null } {
  const smtp = (error ?? {}) as { code?: unknown; responseCode?: unknown };
  const reply = typeof smtp.responseCode === 'number' ? smtp.responseCode : null;
  const code = typeof smtp.code === 'string' ? smtp.code : '';
  if (reply !== null) {
    return { outcome: reply >= 500 ? 'refused' : 'transient', code: reply };
  }
  if (code === 'ETIMEDOUT') {
    return { outcome: 'timeout', code: null };
  }
  if (UNREACHABLE.has(code)) {
    return { outcome: 'unreachable', code: null };
  }
  return { outcome: REFUSED.has(code) ? 'refused' : 'transient', code: null };
}

/** The domain of an address — of `Name <user@host>` too —, for the `Message-ID`. */
function domainOf(from: string): string {
  const at = /@([^\s>]+)/.exec(from);
  return at?.[1] ?? 'remote-claude.local';
}

/**
 * Sends mail through the installation's SMTP server (plan 37, B-05, D-06) — the only place of the
 * backend that knows SMTP, with `nodemailer`.
 *
 * - `starttls` **requires** the upgrade (`requireTLS`): a server that does not offer it is a refusal,
 *   never a mail in clear; `tls` is encrypted from the first byte; `none` is accepted only for
 *   `localhost`, which the configuration enforces (S-12).
 * - The password is read from its file on every send — the push credential's discipline: a file put
 *   right after the boot works at the next mail, and a missing one is `SERVICE_UNAVAILABLE`, never a
 *   boot that stops (S-13).
 * - Every part has a ceiling, checked before a connection opens (S-15); the subject loses `\r`/`\n`
 *   (S-14); no file or URL of the message is ever read by `nodemailer`.
 * - The log says the destination as a digest, the size, the reply code and the duration — never the
 *   subject, the body or the address (S-18).
 */
export class SmtpMailSender implements MailSender {
  readonly configured = true;

  constructor(
    private readonly settings: SmtpSettings,
    private readonly logger: Logger,
    private readonly transport: SmtpTransportFactory = nodemailerTransport,
  ) {}

  messageId(local: string): string {
    return `<${local}@${domainOf(this.settings.from)}>`;
  }

  /** Whether the password reads — what the health report says, without connecting (B-07). */
  async readiness(): Promise<MailReadiness> {
    return (await this.password()) === undefined ? 'passwordUnreadable' : 'ready';
  }

  async send(message: MailMessage): Promise<MailSendResult> {
    const mail = { ...message, subject: plainSubject(message.subject) };
    const oversize = mailOversize(mail);
    if (oversize !== null) {
      throw new MailTooLargeError(oversize);
    }
    const password = await this.password();
    if (password === undefined) {
      throw new MailNotConfiguredError();
    }
    const startedAt = Date.now();
    const result = await this.attempt(mail, password);
    this.logger.debug(
      {
        op: 'mail.send',
        layer: 'adapter',
        module: 'mail',
        to: addressDigest(mail.to),
        bytes: mailSize(mail),
        outcome: result.outcome,
        code: 'code' in result ? result.code : 250,
        durationMs: Date.now() - startedAt,
      },
      'mail handed to the server',
    );
    return result;
  }

  private async attempt(mail: MailMessage, password: string | null): Promise<MailSendResult> {
    const transport = this.transport(this.options(password));
    try {
      await transport.sendMail({
        from: this.settings.from,
        to: mail.to,
        messageId: mail.messageId,
        subject: mail.subject,
        text: mail.text,
        html: mail.html,
        attachments: mail.attachments.map((attachment) => ({
          filename: attachment.name,
          contentType: attachment.contentType,
          content: Buffer.from(attachment.bytes),
        })),
        disableFileAccess: true,
        disableUrlAccess: true,
      });
      return { outcome: 'accepted' };
    } catch (error) {
      return failureOf(error);
    } finally {
      transport.close();
    }
  }

  private options(password: string | null): SMTPTransport.Options {
    const { host, port, security, user } = this.settings;
    return {
      host,
      port,
      secure: security === 'tls',
      requireTLS: security === 'starttls',
      ignoreTLS: security === 'none',
      connectionTimeout: SMTP_TIMEOUTS.connectionMs,
      greetingTimeout: SMTP_TIMEOUTS.greetingMs,
      socketTimeout: SMTP_TIMEOUTS.socketMs,
      ...(user === null || password === null ? {} : { auth: { user, pass: password } }),
    };
  }

  /**
   * The password — `null` when no user logs in, `undefined` when the file is missing or unreadable.
   * Why it does not read goes to the log at `debug`, without the contents.
   */
  private async password(): Promise<string | null | undefined> {
    const file = this.settings.passwordFile;
    if (this.settings.user === null || file === null) {
      return null;
    }
    try {
      return (await readFile(file, 'utf8')).replace(/\r?\n$/, '');
    } catch (error) {
      this.logger.debug(
        { op: 'mail.password', layer: 'adapter', module: 'mail', err: error },
        'mail password file unreadable',
      );
      return undefined;
    }
  }
}

/**
 * The sender when no server is set (S-11): every mail is `SERVICE_UNAVAILABLE`, like the push
 * without its credential — the boot goes on.
 */
export class UnconfiguredMailSender implements MailSender {
  readonly configured = false;

  messageId(local: string): string {
    return `<${local}@remote-claude.local>`;
  }

  readiness(): Promise<MailReadiness> {
    return Promise.resolve('off');
  }

  send(): Promise<MailSendResult> {
    return Promise.reject(new MailNotConfiguredError());
  }
}
