import type { UserId } from '@domain/auth';
import { TerminalId } from '@domain/terminal';
import type { TerminalBroadcaster } from './ports/terminal-broadcaster.port';
import type { TerminalRegistry } from './terminal-registry';

/** What a close leaves for the caller to run once the command is acknowledged. */
export interface ClosedTerminal {
  /** Tells the one watcher the terminal ended, `closedByUser` — after the ack, never ahead of it. */
  afterAck(): void;
}

/** What closing a terminal needs from the caller. */
export interface CloseTerminalCommand {
  readonly userId: UserId;
  readonly terminalId: string;
}

/**
 * How long a closed terminal's shell has to leave on its own `SIGHUP` before `NodePtyHandle` sends
 * `SIGKILL` (ADR-017). Not configuration: no installation's choice changes the shape of "give it a
 * moment, then stop asking".
 */
export const CLOSE_TERMINAL_KILL_AFTER_MS = 3_000;

/**
 * Closes a terminal the caller owns (plan 12, F1 · B-09).
 *
 * Idempotent, like `Terminal.exitWith` itself: `terminal.close` sent twice answers
 * `command.accepted` both times (S-75) — the first call sets the reason and asks the PTY to end,
 * the second finds it already exited and does nothing more.
 */
export class CloseTerminalUseCase {
  constructor(
    private readonly registry: TerminalRegistry,
    private readonly broadcaster: TerminalBroadcaster,
  ) {}

  /**
   * @throws {import('@domain/terminal').TerminalNotFoundError} no live terminal has that id, or it is somebody else's
   */
  execute(command: CloseTerminalCommand): ClosedTerminal | undefined {
    const entry = this.registry.require(TerminalId.create(command.terminalId), command.userId);

    if (entry.terminal.isExited) {
      return undefined;
    }

    // The reason is fixed now, before the PTY goes: the real exit arrives later, through `onExit`,
    // finds the terminal already exited and keeps `closedByUser` — for the trail's one closing line
    // too (S-75).
    entry.terminal.exitWith({ code: null, signal: null, reason: 'closedByUser' });
    entry.handle.close(CLOSE_TERMINAL_KILL_AFTER_MS);
    entry.mirror.dispose();

    return {
      afterAck: () => {
        this.broadcaster.publish(entry.terminal.id, {
          type: 'terminal.exited',
          payload: { terminalId: entry.terminal.id.value, code: null, reason: 'closedByUser' },
        });
      },
    };
  }
}
