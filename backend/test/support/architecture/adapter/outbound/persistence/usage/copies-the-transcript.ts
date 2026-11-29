// A deliberate violation: the usage repository reaching for what reads a conversation — the usage
// tables keep numbers, never what was said (plan 16, B-01, S-02).
import { TRANSCRIPT_STORE } from '../../../../application/transcript/ports/transcript-store.port';

export const copied = TRANSCRIPT_STORE;
