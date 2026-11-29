import type { ConversationRef } from '@domain/engine';
import type { UsageTurn } from '@domain/usage';

/**
 * Where a session hands over what each turn used and cost (plan 16, B-07, D-20) — the arrow
 * session → usage, declared here and implemented outside both modules, so `usage` never imports
 * `session`.
 *
 * Usage is **not** a security boundary — the trail is: neither method ever rejects. A failure is the
 * implementation's to log, with the `turnId`, and the session goes on (S-25).
 */
export interface UsageRecorder {
  /** Records [turn]. Never rejects. */
  record(turn: UsageTurn): Promise<void>;

  /**
   * The opaque baseline the last recorded turn of [conversation] left — what the engine's adapter
   * continues counting from when the conversation is resumed in place (D-02). `null` when there is
   * none, or it could not be read: the first turn then says its cost is unknown. Never rejects.
   */
  baselineOf(conversation: ConversationRef): Promise<Readonly<Record<string, unknown>> | null>;
}

export const USAGE_RECORDER = Symbol('UsageRecorder');
