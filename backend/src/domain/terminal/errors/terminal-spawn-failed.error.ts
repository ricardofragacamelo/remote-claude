import { DomainError } from '@domain/shared';

/**
 * `node-pty` refused to start the shell — a missing executable, a `cwd` that vanished between
 * resolving it and spawning, or the native module itself. `INTERNAL_ERROR`: the caller asked for
 * nothing wrong, the machine could not deliver it.
 */
export class TerminalSpawnFailedError extends DomainError {
  readonly code = 'INTERNAL_ERROR';
  readonly messageKey = 'terminal.error.spawnFailed';

  constructor(override readonly cause: unknown) {
    super('the shell could not be started', {});
  }
}
