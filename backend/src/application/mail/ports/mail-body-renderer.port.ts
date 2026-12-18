/** One body, in its two parts (plan 37, D-08). */
export interface MailBody {
  /** The HTML part, sanitised by the allowed list: no raw HTML, no image, no style, safe links only. */
  readonly html: string;
  /** The `text/plain` part — the same Markdown, as text, for the client that shows no HTML. */
  readonly text: string;
}

/**
 * Turns Markdown into the two parts of a mail (plan 37, B-06, D-23) — the adapter is the only place
 * that knows the Markdown and the sanitiser.
 */
export interface MailBodyRenderer {
  render(markdown: string): MailBody;
}

export const MAIL_BODY_RENDERER = Symbol('MailBodyRenderer');
