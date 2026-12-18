import { createHash } from 'node:crypto';

/**
 * The ceilings of one mail (plan 37, B-05, S-15): the subject, each of the two bodies and each
 * attachment, in bytes of UTF-8, and how many attachments. Checked before a connection is opened —
 * a mail over one of them is refused, never cut.
 */
export const MAIL_LIMITS = {
  subjectBytes: 998,
  bodyBytes: 1_048_576,
  attachmentBytes: 5_242_880,
  attachments: 5,
} as const;

/** One file a mail carries. */
export interface MailAttachment {
  readonly name: string;
  readonly contentType: string;
  readonly bytes: Uint8Array;
}

/**
 * One mail, as the sender takes it: always `multipart/alternative` — the `text` part and the `html`
 * part of the same content (D-08) — with the `Message-ID` its caller generated, so a resend of an
 * uncertain delivery repeats it (D-16).
 */
export interface MailMessage {
  readonly to: string;
  readonly messageId: string;
  readonly subject: string;
  readonly text: string;
  readonly html: string;
  readonly attachments: readonly MailAttachment[];
}

/** The part of a mail past its ceiling. */
export type MailOversize = 'subject' | 'text' | 'html' | 'attachment' | 'attachments';

const encoder = new TextEncoder();

function bytesOf(text: string): number {
  return encoder.encode(text).byteLength;
}

/**
 * The subject on one line: every `\r`, `\n` and other control character becomes a space, so nothing
 * written in it ever starts a header of its own (S-14) — `Re:\r\nBcc: x@y` stays one subject.
 */
export function plainSubject(subject: string): string {
  const spaced = [...subject].map((char) => (isControl(char) ? ' ' : char)).join('');
  return spaced.replace(/ {2,}/g, ' ').trim();
}

/** A character that ends a header line or is not text: C0, DEL and the Unicode line separators. */
function isControl(char: string): boolean {
  const code = char.codePointAt(0) as number;
  return code < 0x20 || code === 0x7f || code === 0x2028 || code === 0x2029;
}

/** The first part of [message] past its ceiling, or `null` when every part fits (S-15). */
export function mailOversize(message: MailMessage): MailOversize | null {
  if (bytesOf(message.subject) > MAIL_LIMITS.subjectBytes) {
    return 'subject';
  }
  if (bytesOf(message.text) > MAIL_LIMITS.bodyBytes) {
    return 'text';
  }
  if (bytesOf(message.html) > MAIL_LIMITS.bodyBytes) {
    return 'html';
  }
  if (message.attachments.length > MAIL_LIMITS.attachments) {
    return 'attachments';
  }
  return message.attachments.some(
    (attachment) => attachment.bytes.byteLength > MAIL_LIMITS.attachmentBytes,
  )
    ? 'attachment'
    : null;
}

/** The size of [message] in bytes — the subject, the two parts and the attachments. */
export function mailSize(message: MailMessage): number {
  return (
    bytesOf(message.subject) +
    bytesOf(message.text) +
    bytesOf(message.html) +
    message.attachments.reduce((sum, attachment) => sum + attachment.bytes.byteLength, 0)
  );
}

/**
 * A short digest of an address — what a log line and the trail say instead of it (B-04, S-09). Case
 * does not change it: the same mailbox is the same digest.
 */
export function addressDigest(address: string): string {
  return createHash('sha256').update(address.trim().toLowerCase()).digest('hex').slice(0, 12);
}

/** Whether [a] and [b] name the same mailbox — compared without case, as the provider says them. */
export function sameAddress(a: string, b: string): boolean {
  return a.trim().toLowerCase() === b.trim().toLowerCase();
}
