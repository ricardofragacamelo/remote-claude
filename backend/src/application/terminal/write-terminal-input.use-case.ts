import type { UserId } from '@domain/auth';
import type { Clock } from '@domain/shared';
import { TerminalId } from '@domain/terminal';
import type { TerminalRegistry } from './terminal-registry';

/** What writing to a terminal needs from the caller. */
export interface WriteTerminalInputCommand {
  readonly userId: UserId;
  readonly terminalId: string;
  readonly data: string;
}

/**
 * Sends keystrokes to a terminal's shell (plan 12, F1 · B-09).
 *
 * No policy guard here: a connection already attached to the terminal needs none of the three
 * checks of opening one — that gate ran when the attach happened, and this use case only reaches
 * a PTY that already exists for this caller.
 *
 * Every call is **human input** (D-06, B-11): the one place the idle-TTL clock resets, because
 * this is the one place a keystroke, and never mere output, reaches a terminal.
 */
export class WriteTerminalInputUseCase {
  constructor(
    private readonly registry: TerminalRegistry,
    private readonly clock: Clock,
  ) {}

  /**
   * @throws {import('@domain/terminal').InvalidTerminalIdError} not a ULID
   * @throws {import('@domain/terminal').TerminalNotFoundError} no live terminal has that id, it is
   *   somebody else's, or it already exited — S-72
   */
  execute(command: WriteTerminalInputCommand): void {
    const entry = this.registry.requireLive(TerminalId.create(command.terminalId), command.userId);
    // Counted, never kept: the trail says how many bytes were typed, never which (D-03).
    entry.terminal.recordInput(this.clock.now(), Buffer.byteLength(command.data, 'utf8'));
    entry.handle.write(command.data);
  }
}
