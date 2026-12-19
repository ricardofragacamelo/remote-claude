import type { AddressInfo } from 'node:net';

import { SMTPServer } from 'smtp-server';

/** One mail the double took: when, who sent it, to whom, and its raw text. */
export interface ReceivedMail {
  readonly at: string;
  readonly from: string;
  readonly to: readonly string[];
  readonly raw: string;
}

/** What the double answers a mail with: take it, refuse it (`5xx`), or have it wait (`4xx`). */
export type SmtpAnswer = 'accept' | { readonly code: number; readonly message: string };

/**
 * How the double behaves once the queued answers run out (plan 37, B-18): it takes every mail, it
 * refuses every mail with `550`, or it never greets a connection — a server that does not answer.
 */
export const SMTP_MODES = ['accept', 'refuse', 'silent'] as const;

export type SmtpMode = (typeof SMTP_MODES)[number];

/** The login the double asks for — absent, it takes mail from anyone without one. */
export interface SmtpLogin {
  readonly user: string;
  readonly password: string;
}

/** Where the double listens, and whom it lets in. */
export interface SmtpDoubleOptions {
  /** `0`, the default, is a free port. */
  readonly port?: number;
  readonly login?: SmtpLogin;
}

/** The refusal of the `refuse` mode. */
const REFUSAL: SmtpAnswer = { code: 550, message: 'mailbox unavailable (e2e double refusing)' };

/**
 * An SMTP server in the process of the test (plan 37, B-05, B-18): `none` on 127.0.0.1, as the e2e's
 * double listens — every mail it takes is kept, the answers a test queues are given in order, and
 * then the {@link SmtpMode} decides. With a login, `AUTH` is offered without TLS (only loopback ever
 * reaches it) and a wrong password is `535`.
 */
export interface SmtpDouble {
  readonly port: number;
  readonly received: ReceivedMail[];
  readonly answers: SmtpAnswer[];
  mode: SmtpMode;
  /** The variables that point the backend at it, without a login. */
  readonly environment: Readonly<Record<string, string>>;
  stop(): Promise<void>;
}

function errorWithCode(answer: Exclude<SmtpAnswer, 'accept'>): Error {
  return Object.assign(new Error(answer.message), { responseCode: answer.code });
}

export async function startSmtpDouble(options: SmtpDoubleOptions = {}): Promise<SmtpDouble> {
  const received: ReceivedMail[] = [];
  const answers: SmtpAnswer[] = [];
  const { login } = options;
  const double = { mode: 'accept' as SmtpMode };
  const server = new SMTPServer({
    authOptional: login === undefined,
    allowInsecureAuth: true,
    authMethods: ['PLAIN', 'LOGIN'],
    disabledCommands: login === undefined ? ['STARTTLS', 'AUTH'] : ['STARTTLS'],
    logger: false,
    onConnect(_session, callback) {
      // Silent: the connection is taken and never greeted — the sender's own clock ends it.
      if (double.mode !== 'silent') {
        callback();
      }
    },
    onAuth(auth, _session, callback) {
      if (login !== undefined && auth.username === login.user && auth.password === login.password) {
        callback(null, { user: auth.username });
        return;
      }
      callback(errorWithCode({ code: 535, message: 'authentication failed' }));
    },
    onData(stream, session, callback) {
      const chunks: Buffer[] = [];
      stream.on('data', (chunk: Buffer) => chunks.push(chunk));
      stream.on('end', () => {
        const answer = answers.shift() ?? (double.mode === 'refuse' ? REFUSAL : 'accept');
        if (answer !== 'accept') {
          callback(errorWithCode(answer));
          return;
        }
        received.push({
          at: new Date().toISOString(),
          from: session.envelope.mailFrom === false ? '' : session.envelope.mailFrom.address,
          to: session.envelope.rcptTo.map((recipient) => recipient.address),
          raw: Buffer.concat(chunks).toString('utf8'),
        });
        callback();
      });
    },
  });
  await new Promise<void>((resolve) => {
    server.listen(options.port ?? 0, '127.0.0.1', resolve);
  });
  const port = (server.server.address() as AddressInfo).port;
  return {
    port,
    received,
    answers,
    get mode(): SmtpMode {
      return double.mode;
    },
    set mode(mode: SmtpMode) {
      double.mode = mode;
    },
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
