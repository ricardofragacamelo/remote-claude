import type { UserId } from './user-id.value-object';

/**
 * Who is making the request, and what the connection they arrived on carries — the claims the
 * terminal's guards compose over (plan 12, D-02, D-09): the interruptor (B-02) reads `userId`, the
 * "only from the web" rule reads `clientId`/`installId`, and step-up reads `authTime`.
 *
 * A plain shape and not a class: like {@link import('../../../application/auth').Authentication} and
 * {@link import('../../../application/auth/authorize-folder-read.use-case').FolderReader} before it,
 * there is no invariant here beyond what the type already states.
 */
export interface Principal {
  readonly userId: UserId;

  /** The token's `azp` claim — `null` when it carries none. */
  readonly clientId: string | null;

  /**
   * The installation this socket belongs to, when the client is a device — `null` for a browser.
   * See {@link import('../../../infrastructure/websocket/connection-registry').Connection.installId}.
   */
  readonly installId: string | null;

  /**
   * The token's `auth_time` claim, turned into a date — `null` when the token carries none. A token
   * without it is never treated as "just authenticated": {@link isRecentlyAuthenticated} below fails
   * closed on `null`, rather than quietly letting an older token's silence stand for "very recent".
   */
  readonly authTime: Date | null;
}
