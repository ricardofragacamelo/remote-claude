import type { AddressInfo } from 'node:net';

import { SMTPServer } from 'smtp-server';

/** One mail the double took: who sent it, to whom, and its raw text. */
export interface ReceivedMail {
  readonly from: string;
  readonly to: readonly string[];
  readonly raw: string;
}

/** What the double answers a mail with: take it, refuse it (`5xx`), or have it wait (`4xx`). */
export type SmtpAnswer = 'accept' | { readonly code: number; readonly message: string };

/**
 * An SMTP server in the process of the test (plan 37, B-05): `none` on localhost, as the e2e's
 * double listens, with no login — every mail it takes is kept, and the answers a test queues are
 * given in order before it goes back to taking them.
 */
export interface SmtpDouble {
  readonly port: number;
  readonly received: ReceivedMail[];
  readonly answers: SmtpAnswer[];
  /** The variables that point the backend at it. */
  readonly environment: Readonly<Record<string, string>>;
  stop(): Promise<void>;
}

export async function startSmtpDouble(): Promise<SmtpDouble> {
  const received: ReceivedMail[] = [];
  const answers: SmtpAnswer[] = [];
  const server = new SMTPServer({
    authOptional: true,
    disabledCommands: ['STARTTLS', 'AUTH'],
    logger: false,
    onData(stream, session, callback) {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('end', () => {
        const answer = answers.shift() ?? 'accept';
        if (answer !== 'accept') {
          const error = Object.assign(new Error(answer.message), { responseCode: answer.code });
          callback(error);
          return;
        }
        received.push({
          from: session.envelope.mailFrom === false ? '' : session.envelope.mailFrom.address,
          to: session.envelope.rcptTo.map((recipient) => recipient.address),
          raw: Buffer.concat(chunks).toString('utf8'),
        });
        callback();
      });
    },
  });
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });
  const port = (server.server.address() as AddressInfo).port;
  return {
    port,
    received,
    answers,
    environment: {
      RC_MAIL_SMTP_HOST: '127.0.0.1',
      RC_MAIL_SMTP_PORT: String(port),
      RC_MAIL_SMTP_SECURITY: 'none',
      RC_MAIL_FROM: 'Workflows <workflows@remote-claude.test>',
    },
    stop: () =>
      new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      }),
  };
}
