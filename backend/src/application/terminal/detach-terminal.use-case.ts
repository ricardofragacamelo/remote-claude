import type { UserId } from '@domain/auth';
import type { Clock } from '@domain/shared';
import { TerminalId } from '@domain/terminal';
import type { TerminalBroadcaster } from './ports/terminal-broadcaster.port';
import type { TerminalRegistry } from './terminal-registry';

/** What detaching needs from the caller. */
export interface DetachTerminalCommand {
  readonly userId: UserId;
  readonly terminalId: string;
  readonly connectionId: string;
}

/**
 * This connection stops watching a terminal, which keeps running (plan 12, B-18, S-141) — what
 * closing a folder tab does while the page stays open. Nobody watches it now, so the detach grace
 * (D-06, B-11) ends it with `viewerGone` unless a connection reattaches first: the same as when the
 * whole connection goes.
 *
 * Never takes a terminal from another window: a connection that is not the watcher changes nothing,
 * which is also what makes a repeated detach `command.accepted` with no effect.
 */
export class DetachTerminalUseCase {
  constructor(
    private readonly registry: TerminalRegistry,
    private readonly broadcaster: TerminalBroadcaster,
    private readonly clock: Clock,
  ) {}

  /** @throws {import('@domain/terminal').TerminalNotFoundError} unknown, ended, or somebody else's */
  execute(command: DetachTerminalCommand): void {
    const entry = this.registry.requireLive(TerminalId.create(command.terminalId), command.userId);

    if (this.broadcaster.watcherOf(entry.terminal.id) !== command.connectionId) {
      return;
    }

    this.broadcaster.release(entry.terminal.id, command.connectionId);
    entry.terminal.detach(this.clock.now());
  }
}
