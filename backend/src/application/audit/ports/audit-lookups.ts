import type { ConversationRef } from '@domain/engine';
import type { UserId } from '@domain/auth';

/**
 * What the reading of the trail asks `session` (plan 14, D-05): whether a session runs in this
 * process, and which of its invocations have a question open. Read-only, and never the registry of
 * another module read from inside.
 */
export interface LiveSessionLookup {
  isLive(sessionId: string): boolean;
  awaiting(sessionId: string): ReadonlySet<string>;
}

export const LIVE_SESSION_LOOKUP = Symbol('LiveSessionLookup');

/**
 * The title of a conversation, read at the moment it is shown (plan 14, D-04) — never written to the
 * database: it is the first prompt. `null` when the engine does not know it or cannot be read (S-52).
 */
export interface ConversationTitleLookup {
  titleOf(conversation: ConversationRef): Promise<string | null>;
}

export const CONVERSATION_TITLE_LOOKUP = Symbol('ConversationTitleLookup');

/** The name of a device of the user, read when shown — a device can be renamed (plan 14, D-06). */
export interface DeviceNameLookup {
  nameOf(userId: UserId, deviceId: string): Promise<string | null>;
}

export const DEVICE_NAME_LOOKUP = Symbol('DeviceNameLookup');
