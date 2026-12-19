import { expect } from '@playwright/test';

import { environment } from './environment';

/**
 * The doubles of plan 37's suite (B-18), served by the scripted backend beside the product: the SMTP
 * server the installation's mail goes to, the receiver its webhooks reach, and the door that makes a
 * scheduled time come due without waiting for the clock (D-18). The stack points the product at them
 * (`mailProviderDouble` and `webhookReceiverDouble` in `scripts/lib/stack.mjs`); a spec reads what
 * crossed and steers what they answer, and the product's own code does the rest.
 */

const MAIL_DOUBLE = '/e2e/mail-double';
const WEBHOOK_RECEIVER = '/e2e/webhook-receiver';
const SCHEDULES_DOOR = '/e2e/schedules';

/** One mail the double took. */
export interface ReceivedMail {
  readonly at: string;
  readonly from: string;
  readonly to: readonly string[];
  readonly raw: string;
}

/** One request the receiver took, as it came. */
export interface ReceivedCall {
  readonly method: string;
  readonly path: string;
  readonly headers: Readonly<Record<string, string | string[] | undefined>>;
  readonly body: string;
}

/** What the receiver answers next. */
export interface ReceiverAnswer {
  readonly status: number;
  readonly body?: string;
  readonly headers?: Readonly<Record<string, string>>;
}

async function door(path: string, init: RequestInit = {}): Promise<Response> {
  return fetch(`${environment.backendUrl}${path}`, {
    ...init,
    headers: { 'content-type': 'application/json', ...init.headers },
  });
}

async function answered<T>(response: Response, status: number): Promise<T> {
  const text = await response.text();
  expect(response.status, text).toBe(status);
  return (text === '' ? null : JSON.parse(text)) as T;
}

/** Every mail the double took, oldest first. */
export async function mailsReceived(): Promise<readonly ReceivedMail[]> {
  const body = await answered<{ messages: ReceivedMail[] }>(
    await door(`${MAIL_DOUBLE}/messages`),
    200,
  );
  return body.messages;
}

/** The mails forgotten, and the double taking mail again — what every test starts from. */
export async function forgetMails(): Promise<void> {
  await answered(await door(`${MAIL_DOUBLE}/messages`, { method: 'DELETE' }), 204);
}

/** The double from now on: taking mail, refusing it with `550`, or never answering. */
export async function mailServer(mode: 'accept' | 'refuse' | 'silent'): Promise<void> {
  await answered(
    await door(`${MAIL_DOUBLE}/mode`, { method: 'PUT', body: JSON.stringify({ mode }) }),
    200,
  );
}

/** Where the receiver listens — `http://127.0.0.1:<port>`, the origin of the run's allowlist entry. */
export async function receiverOrigin(): Promise<string> {
  return (await answered<{ origin: string }>(await door(WEBHOOK_RECEIVER), 200)).origin;
}

/** Every call the receiver took, oldest first. */
export async function callsReceived(): Promise<readonly ReceivedCall[]> {
  const body = await answered<{ calls: ReceivedCall[] }>(
    await door(`${WEBHOOK_RECEIVER}/calls`),
    200,
  );
  return body.calls;
}

/** The calls and the queued answers forgotten. */
export async function forgetCalls(): Promise<void> {
  await answered(await door(`${WEBHOOK_RECEIVER}/calls`, { method: 'DELETE' }), 204);
}

/** Queues what the receiver answers next, in order. */
export async function receiverAnswers(...answers: readonly ReceiverAnswer[]): Promise<void> {
  for (const answer of answers) {
    await answered(
      await door(`${WEBHOOK_RECEIVER}/answers`, { method: 'POST', body: JSON.stringify(answer) }),
      201,
    );
  }
}

/**
 * The next time of the active schedule of [workflowId] written a second ago (D-18) — and, [missed],
 * the row unlooked-at for an hour, so the pass skips it as passed while the backend was off. Answers
 * the instant written: the `trigger.data.firedAt` of the run it fires.
 */
export async function scheduleComesDue(workflowId: string, missed = false): Promise<string> {
  const body = await answered<{ firedAt: string }>(
    await door(`${SCHEDULES_DOOR}/${workflowId}/due`, {
      method: 'POST',
      body: JSON.stringify({ missed }),
    }),
    200,
  );
  return body.firedAt;
}

/** One part of a MIME message: its headers, lowercased, and its body decoded. */
export interface MailPart {
  readonly headers: string;
  readonly body: string;
}

function decoded(headers: string, body: string): string {
  if (/content-transfer-encoding:\s*base64/i.test(headers)) {
    return Buffer.from(body.replace(/\s+/g, ''), 'base64').toString('utf8');
  }
  if (/content-transfer-encoding:\s*quoted-printable/i.test(headers)) {
    const bytes = body
      .replace(/=\r?\n/g, '')
      .replace(/=([0-9A-F]{2})/gi, (_, hex: string) => String.fromCharCode(parseInt(hex, 16)));
    return Buffer.from(bytes, 'latin1').toString('utf8');
  }
  return body;
}

/**
 * The leaf parts of [raw], in order — each boundary of a `multipart/*` followed down. Enough MIME for
 * what `nodemailer` writes: what a spec asserts is the product's message, not a parser.
 */
export function mailParts(raw: string): readonly MailPart[] {
  const split = /\r?\n\r?\n/.exec(raw);
  const headers = split === null ? raw : raw.slice(0, split.index);
  const body = split === null ? '' : raw.slice(split.index + split[0].length);
  const unfolded = headers.replace(/\r?\n[ \t]+/g, ' ');
  const boundary = /boundary="?([^";\r\n]+)"?/i.exec(unfolded)?.[1];
  if (!/content-type:\s*multipart\//i.test(unfolded) || boundary === undefined) {
    return [{ headers: unfolded.toLowerCase(), body: decoded(unfolded, body) }];
  }
  return body
    .split(`--${boundary}`)
    .slice(1)
    .filter((part) => !part.startsWith('--'))
    .flatMap((part) => mailParts(part.replace(/^\r?\n/, '')));
}
