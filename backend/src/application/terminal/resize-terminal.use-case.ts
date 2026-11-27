import type { UserId } from '@domain/auth';
import { assertValidTerminalDimensions, TerminalId } from '@domain/terminal';
import type { TerminalRegistry } from './terminal-registry';

/** What resizing a terminal needs from the caller. */
export interface ResizeTerminalCommand {
  readonly userId: UserId;
  readonly terminalId: string;
  readonly cols: number;
  readonly rows: number;
}

/**
 * Resizes a terminal's shell to follow the viewer's own window (plan 12, F1 · B-09).
 *
 * Resizing to the size it already is never reaches the PTY (S-74): `Terminal.resize` says so, and
 * nothing sends `SIGWINCH` for a size nothing changed.
 */
export class ResizeTerminalUseCase {
  constructor(private readonly registry: TerminalRegistry) {}

  /**
   * @throws {import('@domain/terminal').TerminalDimensionsInvalidError} past the ceiling
   * @throws {import('@domain/terminal').InvalidTerminalIdError} not a ULID
   * @throws {import('@domain/terminal').TerminalNotFoundError} no live terminal has that id, it is
   *   somebody else's, or it already exited
   */
  execute(command: ResizeTerminalCommand): void {
    assertValidTerminalDimensions(command.cols, command.rows);

    const entry = this.registry.requireLive(TerminalId.create(command.terminalId), command.userId);
    const changed = entry.terminal.resize(command.cols, command.rows);

    if (changed) {
      entry.handle.resize(command.cols, command.rows);
      entry.mirror.resize(command.cols, command.rows);
    }
  }
}
