/** A conversation a responder keeps between questions (D-16). */
export interface ResponderConversation {
  readonly engine: string;
  readonly id: string;
}

/**
 * The responders alive in this installation (plan 35, B-14, D-17): their own ceiling — beside the
 * global limit of sessions, which they count against too —, the session each request is being
 * answered in, and the conversation each workflow keeps per folder when it is `persistent`. In memory:
 * a restart loses the conversations, and the next question starts a new one.
 */
export class Responders {
  private readonly live = new Map<string, string>();
  private reserved = 0;
  private readonly conversations = new Map<string, ResponderConversation>();

  private readonly maxOf: () => number;

  /**
   * @param max how many may be alive at once — `RC_WORKFLOW_MAX_RESPONDERS`, or the function that
   *   reads it in force (ADR-033)
   */
  constructor(max: number | (() => number)) {
    this.maxOf = typeof max === 'number' ? () => max : max;
  }

  /** How many may be alive at once, now. */
  get max(): number {
    return this.maxOf();
  }

  /** A place for one more, held until it opens or gives up — `false` at the ceiling (S-77). */
  reserve(): boolean {
    if (this.live.size + this.reserved >= this.max) {
      return false;
    }
    this.reserved += 1;
    return true;
  }

  /** Gives back a place [reserve] held, when the session did not open. */
  release(): void {
    this.reserved = Math.max(0, this.reserved - 1);
  }

  /** The reserved place is now [sessionId], answering [requestId]. */
  opened(sessionId: string, requestId: string): void {
    this.release();
    this.live.set(sessionId, requestId);
  }

  closed(sessionId: string): void {
    this.live.delete(sessionId);
  }

  /** Whether [sessionId] is a responder — whose own questions are refused (D-15). */
  isResponder(sessionId: string): boolean {
    return this.live.has(sessionId);
  }

  /** The responder session answering [requestId], while one is. */
  sessionOf(requestId: string): string | null {
    for (const [sessionId, request] of this.live) {
      if (request === requestId) {
        return sessionId;
      }
    }
    return null;
  }

  conversationOf(key: string): ResponderConversation | null {
    return this.conversations.get(key) ?? null;
  }

  remember(key: string, conversation: ResponderConversation | null): void {
    if (conversation === null) {
      this.conversations.delete(key);
    } else {
      this.conversations.set(key, conversation);
    }
  }
}
