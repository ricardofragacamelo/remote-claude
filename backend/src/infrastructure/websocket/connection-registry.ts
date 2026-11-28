import type { UserId } from '@domain/auth';

/** The half of a socket this code needs. Narrow on purpose, so a test can stand in for it. */
export interface Sendable {
  send(data: string): void;
  close(code?: number, reason?: string): void;

  /**
   * Bytes queued on the socket and not yet handed to the network — how far behind this client is.
   * Absent from a stand-in that never falls behind.
   */
  readonly bufferedAmount?: number;
}

/** Told when a connection leaves the registry, whatever took it out. */
export type ConnectionRemoved = (connectionId: string) => void;

/** One open connection, and everything known about it. */
export interface Connection {
  readonly id: string;
  readonly socket: Sendable;
  userId: UserId | null;
  locale: string;

  /**
   * The installation this socket belongs to, when the client is a device.
   *
   * `null` is the browser. It is kept on the connection rather than looked up per command for one
   * reason: revoking a device has to close its sockets **now**, and a lookup cannot find a socket
   * that never said which device it was.
   */
  installId: string | null;

  /**
   * The address of the peer of this socket, as the TCP connection itself says — never a header a
   * client or a proxy can write (`X-Forwarded-For`). What the terminal's trail records for who opened
   * and who took over a shell (plan 12, D-03). `null` when the transport did not say.
   */
  readonly remoteAddress: string | null;

  /**
   * The client the current token was issued to — the `azp` claim, `null` when it carries none.
   * Kept here, not just at handshake time, for the terminal's "only from the web" rule (plan 12,
   * D-09), which a command issued over an already-open socket needs to read as well.
   */
  clientId: string | null;

  /**
   * When the human last typed a credential, by the current token's `auth_time` claim — `null` when
   * it carries none. Renewed on every `connection.reauthenticate`, since a stale value here would
   * make step-up (plan 12, D-02) trust a presence proof the socket no longer holds.
   */
  authTime: Date | null;

  expiresAt: Date | null;
  readonly attached: Set<string>;
}

/**
 * Who is connected, and to what.
 *
 * One session is watched by many connections — the desktop browser, the phone, a second tab — and
 * this is what turns a session id into the list of sockets that have to hear about it.
 */
export class ConnectionRegistry {
  private readonly connections = new Map<string, Connection>();
  private readonly removed = new Set<ConnectionRemoved>();

  /** Registers a socket that has not authenticated yet. */
  register(id: string, socket: Sendable, remoteAddress: string | null = null): Connection {
    const connection: Connection = {
      id,
      socket,
      userId: null,
      locale: 'en',
      installId: null,
      remoteAddress,
      clientId: null,
      authTime: null,
      expiresAt: null,
      attached: new Set<string>(),
    };

    this.connections.set(id, connection);
    return connection;
  }

  get(id: string): Connection | null {
    return this.connections.get(id) ?? null;
  }

  /**
   * Takes a connection out, and tells whoever holds something on its behalf — once, however many
   * ways its end arrives (a close, a disconnect, a failed send, the shutdown).
   */
  remove(id: string): void {
    if (!this.connections.delete(id)) {
      return;
    }

    for (const listener of this.removed) {
      listener(id);
    }
  }

  /**
   * Hears every connection that leaves — the hook a module uses to let go of what a socket held,
   * without a branch of its business in the gateway (the watched folders of plan 07, S-142).
   *
   * @returns the way to stop hearing
   */
  onRemoved(listener: ConnectionRemoved): () => void {
    this.removed.add(listener);

    return () => {
      this.removed.delete(listener);
    };
  }

  /**
   * Every connection of one installation of one user.
   *
   * Scoped by user as well as by installation, because the installation id is only unique inside
   * an account: two people on the same phone are two devices, and revoking one may not drop the
   * other's socket.
   */
  forDevice(userId: UserId, installId: string): Connection[] {
    return [...this.connections.values()].filter(
      (connection) =>
        connection.installId === installId && connection.userId?.value === userId.value,
    );
  }

  /**
   * How many sockets are open, how many of them signed in, and how many sessions they are attached
   * to — the gateway's item of the health of the installation (plan 18, B-25). Counts, never who.
   */
  census(): { connections: number; authenticated: number; attachedSessions: number } {
    const all = [...this.connections.values()];
    const sessions = new Set(all.flatMap((connection) => [...connection.attached]));

    return {
      connections: all.length,
      authenticated: all.filter((connection) => connection.userId !== null).length,
      attachedSessions: sessions.size,
    };
  }

  /** Every connection watching a session. */
  forSession(sessionId: string): Connection[] {
    return [...this.connections.values()].filter((connection) =>
      connection.attached.has(sessionId),
    );
  }

  get size(): number {
    return this.connections.size;
  }
}
