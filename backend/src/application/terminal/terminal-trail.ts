import type { RecordAuditEventCommand } from '@application/audit';
import type { Clock } from '@domain/shared';
import type { Terminal, TerminalExitReason } from '@domain/terminal';

/** The socket a terminal is opened or taken over from — what the trail says about "from where". */
export interface TerminalConnection {
  readonly connectionId: string;
  /** `web` without an `installId`, `app` with one — the kind of client, never what it declared. */
  readonly clientKind: 'web' | 'app';
  /** The peer address of the TCP connection itself, never a forwarded header. */
  readonly address: string | null;
}

/** Why a terminal's trail closed — every reason a terminal ends with, and a spawn that never ran. */
export type TerminalCloseReason = TerminalExitReason | 'spawnFailed';

/** How a terminal ended, as the trail records it. */
export interface TerminalClosing {
  readonly code: number | null;
  readonly signal: string | null;
  readonly reason: TerminalCloseReason;
  readonly bytesIn: number;
  readonly bytesOut: number;
}

/** Writes one fact of the trail — `RecordAuditEventUseCase`, seen from here. */
export interface TerminalTrailWriter {
  execute(command: RecordAuditEventCommand): Promise<string>;
}

/**
 * Where a trail write that nobody waits for reports its failure (D-03): closing a terminal never
 * waits on the database, so a failure there has no caller to throw to.
 *
 * Callbacks rather than a logger, because `application/` has none.
 */
export interface TerminalTrailReporter {
  closeFailed(error: unknown, terminalId: string): void;
}

export const TERMINAL_TRAIL_REPORTER = Symbol('TerminalTrailReporter');

/**
 * The terminal's trail (plan 12, B-12, D-03): opening, taking over and closing a shell — **never** a
 * keystroke and never the output. The password typed into `sudo` is a keystroke; the trail counts
 * bytes, and that is all it knows about them.
 *
 * - `opened` is written **before** the spawn, and awaited: without a trail, no shell (S-100, S-101).
 * - `attached` is written before a reattach is answered, for the same reason (S-104).
 * - `closed` is never awaited: a shell that will not die because the database is down is worse than
 *   a missing row — the failure goes to the reporter, and the process dies all the same (S-103).
 */
export class TerminalTrail {
  constructor(
    private readonly writer: TerminalTrailWriter,
    private readonly reporter: TerminalTrailReporter,
    private readonly clock: Clock,
  ) {}

  /** @throws whatever the trail throws — and then nothing opens */
  async opened(terminal: Terminal, connection: TerminalConnection): Promise<void> {
    await this.writer.execute({
      userId: terminal.ownerId,
      kind: 'terminal.opened',
      subjectId: terminal.id.value,
      subjectLabel: terminal.folder.value,
      details: { ...terminal.describe(), ...connectionDetails(connection) },
      at: terminal.startedAt,
    });
  }

  /** @throws whatever the trail throws — and then the reattach is refused */
  async attached(terminal: Terminal, connection: TerminalConnection): Promise<void> {
    await this.writer.execute({
      userId: terminal.ownerId,
      kind: 'terminal.attached',
      subjectId: terminal.id.value,
      subjectLabel: terminal.folder.value,
      details: connectionDetails(connection),
      at: this.clock.now(),
    });
  }

  /** Never throws, never waits: a failure is reported, and the caller carries on. */
  closed(terminal: Terminal, closing: TerminalClosing): void {
    const at = this.clock.now();

    this.writer
      .execute({
        userId: terminal.ownerId,
        kind: 'terminal.closed',
        subjectId: terminal.id.value,
        subjectLabel: terminal.folder.value,
        details: {
          durationMs: Math.max(0, at.getTime() - terminal.startedAt.getTime()),
          code: closing.code,
          signal: closing.signal,
          reason: closing.reason,
          bytesIn: closing.bytesIn,
          bytesOut: closing.bytesOut,
        },
        at,
      })
      .catch((error: unknown) => {
        this.reporter.closeFailed(error, terminal.id.value);
      });
  }
}

/** What the trail says about the socket. */
function connectionDetails(connection: TerminalConnection): Readonly<Record<string, unknown>> {
  return {
    connectionId: connection.connectionId,
    clientKind: connection.clientKind,
    address: connection.address,
  };
}
