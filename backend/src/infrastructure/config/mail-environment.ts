import { resolve } from 'node:path';
import { z } from 'zod';

/**
 * The SMTP server mail leaves through (plan 37, B-05, ADR-031) — `restart`: the sender is built when
 * the backend starts (D-27). Nothing here is a secret: the password is a **file**, and only its path
 * is a variable.
 */

/** How the connection to the server is protected. */
export const MAIL_SECURITIES = ['starttls', 'tls', 'none'] as const;

export type MailSecurity = (typeof MAIL_SECURITIES)[number];

/** The names that mean this machine — the only hosts `none` is accepted for (S-12). */
const LOOPBACK_HOSTS: ReadonlySet<string> = new Set(['localhost', '127.0.0.1', '::1', '[::1]']);

/** An empty value reads as an absent one — `.env.example` lists the variables with nothing after `=`. */
const absentWhenEmpty = (value: unknown): unknown =>
  typeof value === 'string' && value.trim() === '' ? undefined : value;

const optionalText = z.preprocess(absentWhenEmpty, z.string().trim().max(1_000).optional());

/** The variables of the mail, as the core's schema takes them. */
export const mailVariables = {
  RC_MAIL_SMTP_HOST: optionalText,
  RC_MAIL_SMTP_PORT: z.preprocess(
    absentWhenEmpty,
    z.coerce.number().int().min(1).max(65_535).default(587),
  ),
  RC_MAIL_SMTP_SECURITY: z.preprocess(absentWhenEmpty, z.enum(MAIL_SECURITIES).default('starttls')),
  RC_MAIL_SMTP_USER: optionalText,
  RC_MAIL_SMTP_PASSWORD_FILE: optionalText,
  RC_MAIL_FROM: optionalText,
};

/** The variables once read. */
export interface MailVariables {
  readonly RC_MAIL_SMTP_HOST?: string | undefined;
  readonly RC_MAIL_SMTP_PORT: number;
  readonly RC_MAIL_SMTP_SECURITY: MailSecurity;
  readonly RC_MAIL_SMTP_USER?: string | undefined;
  readonly RC_MAIL_SMTP_PASSWORD_FILE?: string | undefined;
  readonly RC_MAIL_FROM?: string | undefined;
}

/** The server, when one is set. */
export interface SmtpSettings {
  readonly host: string;
  readonly port: number;
  readonly security: MailSecurity;
  /** The user logged in with — `null` sends without logging in. */
  readonly user: string | null;
  /** The file that holds the password, resolved — read when a mail goes out, never at boot. */
  readonly passwordFile: string | null;
  /** The sender of every mail. */
  readonly from: string;
}

/** The mail of the installation: no server is mail switched off — never a boot that stops (S-11). */
export interface MailConfig {
  readonly smtp: SmtpSettings | null;
}

/**
 * The relations the variables alone cannot state (S-12): `none` only for this machine, a sender once
 * there is a server, and a password file for a user.
 */
export function checkMail(env: MailVariables, context: z.RefinementCtx): void {
  const host = env.RC_MAIL_SMTP_HOST;
  if (host === undefined) {
    return;
  }
  if (env.RC_MAIL_SMTP_SECURITY === 'none' && !LOOPBACK_HOSTS.has(host.toLowerCase())) {
    context.addIssue({
      code: 'custom',
      path: ['RC_MAIL_SMTP_SECURITY'],
      message: 'none is accepted only for localhost: a real server would get the mail in clear',
    });
  }
  if (env.RC_MAIL_FROM === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['RC_MAIL_FROM'],
      message: 'is required once RC_MAIL_SMTP_HOST is set',
    });
  }
  if (env.RC_MAIL_SMTP_USER !== undefined && env.RC_MAIL_SMTP_PASSWORD_FILE === undefined) {
    context.addIssue({
      code: 'custom',
      path: ['RC_MAIL_SMTP_PASSWORD_FILE'],
      message: 'is required once RC_MAIL_SMTP_USER is set',
    });
  }
}

/** The mail of [env] — `smtp: null` when no host is set. */
export function mailConfigOf(env: MailVariables): MailConfig {
  const host = env.RC_MAIL_SMTP_HOST;
  if (host === undefined) {
    return { smtp: null };
  }
  const passwordFile = env.RC_MAIL_SMTP_PASSWORD_FILE;
  return {
    smtp: {
      host,
      port: env.RC_MAIL_SMTP_PORT,
      security: env.RC_MAIL_SMTP_SECURITY,
      user: env.RC_MAIL_SMTP_USER ?? null,
      passwordFile: passwordFile === undefined ? null : resolve(passwordFile),
      from: env.RC_MAIL_FROM ?? '',
    },
  };
}
