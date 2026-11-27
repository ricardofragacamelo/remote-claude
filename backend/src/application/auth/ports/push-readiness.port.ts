/**
 * Whether this backend can send a push at all (plan 17, D-05) — the credential the configuration
 * points at exists and reads.
 *
 * It is what lets the devices screen tell "this phone is not reachable" apart from "nothing is":
 * with no credential, every device reads as unreachable, and the honest answer is the server's
 * (02 · D-20). The answer names no provider — the file does, and nothing here reads it aloud.
 */
export interface PushReadiness {
  isConfigured(): Promise<boolean>;
}

export const PUSH_READINESS = Symbol('PushReadiness');
