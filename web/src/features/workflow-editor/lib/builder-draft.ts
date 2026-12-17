/** A request the assistant's box gets ready — `nonce` tells one asked twice apart (plan 39, D-19). */
export interface BuilderDraft {
  readonly text: string;
  readonly nonce: number;
  /** The files it mentions — of one the backend refused, given back (plan 41, S-63). */
  readonly attachments?: readonly string[];
}
