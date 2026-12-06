/**
 * One pending permission request of a session, as the box projects it (plan 31, D-02).
 *
 * `payload` is the `permission.requested` payload, built by `permission` — the box never reads the
 * tool's name or input, it hands the card the request's own description.
 */
export interface PendingPermission {
  readonly requestId: string;
  readonly sessionId: string;
  readonly userId: string;
  /** The folder of the session — what a screen opens it in; `null` when it has none. */
  readonly folder: string | null;
  /** What it asks: a `question`, a `plan`, or leave to run a tool — `permission`. */
  readonly kind: 'question' | 'plan' | 'permission';
  readonly requestedAt: Date;
  readonly expiresAt: Date;
  readonly payload: Readonly<Record<string, unknown>>;
}

/**
 * The pending requests of the sessions, read from the registry at the moment (B-07). In memory: a
 * restart takes them with the process, and the box shows none of what nobody will receive (S-44).
 */
export interface PendingPermissions {
  /** The pending requests of one person, across every session. */
  pendingOf(userId: string): readonly PendingPermission[];

  /** One pending request, whoever's it is; `null` when it is not pending (or never was). */
  find(requestId: string): PendingPermission | null;
}

export const PENDING_PERMISSIONS = Symbol('PendingPermissions');
