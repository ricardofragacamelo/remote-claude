/** A request the assistant's box gets ready — `nonce` tells one asked twice apart (plan 39, D-19). */
export interface BuilderDraft {
  readonly text: string;
  readonly nonce: number;
}
