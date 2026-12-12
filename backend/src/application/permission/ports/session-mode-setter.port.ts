import type { UserId } from '@domain/auth';
import type { PermissionMode, SessionId } from '@domain/session';

/**
 * Puts a session in a mode, as the client's `session.setPermissionMode` does — what a plan a
 * workflow approved goes on in (plan 35, D-14). Implemented by an adapter over the session module.
 */
export interface SessionModeSetter {
  set(sessionId: SessionId, mode: PermissionMode, userId: UserId): Promise<void>;
}

export const SESSION_MODE_SETTER = Symbol('SessionModeSetter');
