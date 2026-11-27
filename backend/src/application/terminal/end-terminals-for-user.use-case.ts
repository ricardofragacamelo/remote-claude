import type { UserId } from '@domain/auth';
import { END_TERMINAL_KILL_AFTER_MS, TerminalEnder } from './terminal-ender';
import type { TerminalRegistry } from './terminal-registry';

/**
 * Ends every live terminal of one user — an allowlist reload revoking them (D-08, B-11).
 *
 * "Inclusive o que estava nascendo durante a recarga" is `OpenTerminalUseCase`'s own job (S-13):
 * this use case only reaches terminals already in the registry when it runs, which is why the
 * open re-checks the allowlist itself right before adding its entry.
 */
export class EndTerminalsForUserUseCase {
  constructor(
    private readonly registry: TerminalRegistry,
    private readonly ender: TerminalEnder,
  ) {}

  /** @returns how many terminals of `userId` were ended */
  execute(userId: UserId): number {
    const mine = this.registry
      .all()
      .filter((live) => live.terminal.isOwnedBy(userId) && !live.terminal.isExited);

    for (const live of mine) {
      this.ender.end(live, 'disabled', END_TERMINAL_KILL_AFTER_MS);
    }

    return mine.length;
  }
}
