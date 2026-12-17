import type { Principal } from '@domain/auth';
import type { Clock } from '@domain/shared';
import { assertTerminalCanOpen, TerminalId } from '@domain/terminal';
import type { Terminal } from '@domain/terminal';
import type { TerminalAllowlistSource } from './ports/terminal-allowlist.port';
import type { TerminalBroadcaster } from './ports/terminal-broadcaster.port';
import type { TerminalRegistry } from './terminal-registry';
import type { TerminalConnection, TerminalTrail } from './terminal-trail';

/** What reattaching to a terminal needs from the caller. */
export interface AttachTerminalCommand {
  readonly principal: Principal;
  readonly terminalId: string;
  /** The socket asking — recorded in the trail when it is not the one already watching (S-104). */
  readonly connection: TerminalConnection;
}

/** A terminal a `terminal.attach` answered with. */
export interface AttachedTerminal {
  readonly terminal: Terminal;

  /** The serialized screen a reattach replays before the live stream continues (D-07). */
  readonly snapshot: string;

  /** The stream's own position — the ack's `seq`, so the caller knows where `terminal.output` resumes. */
  readonly seq: number;
}

/**
 * Reattaches a connection to a terminal already running — a reconnect, or a second tab on the
 * same one (plan 12, D-07, F1 · B-10).
 *
 * Guarded exactly like opening one (D-02): a connection that could not open a terminal right now
 * may not reattach to one either, so the same three checks run first. Who ends up *watching*
 * after this — the single-viewer takeover of D-07 — is the gateway handler's: this use case only
 * proves the terminal is reachable and says where its screen and its stream stand.
 */
export class AttachTerminalUseCase {
  constructor(
    private readonly allowlist: TerminalAllowlistSource,
    private readonly registry: TerminalRegistry,
    private readonly broadcaster: TerminalBroadcaster,
    private readonly clock: Clock,
    private readonly webClientId: string,
    /** The terminal's configuration in force — the step-up window changes on the settings screen. */
    private readonly terminal: { readonly stepUpWindowMs: number },
    private readonly trail: TerminalTrail,
  ) {}

  /**
   * @throws {import('@domain/terminal').TerminalDisabledError} the terminal is off for this user
   * @throws {import('@domain/terminal').TerminalWebOnlyError} the request did not come from the web
   * @throws {import('@domain/auth').StepUpRequiredError} no recent-enough credential
   * @throws {import('@domain/terminal').InvalidTerminalIdError} not a ULID
   * @throws {import('@domain/terminal').TerminalNotFoundError} no live terminal has that id, it is
   *   somebody else's, or it already exited
   */
  async execute(command: AttachTerminalCommand): Promise<AttachedTerminal> {
    const userId = command.principal.userId;

    assertTerminalCanOpen(
      this.allowlist.allowsTerminal(userId.value),
      command.principal,
      this.webClientId,
      this.clock.now(),
      this.terminal.stepUpWindowMs,
    );

    const entry = this.registry.requireLive(TerminalId.create(command.terminalId), userId);

    // Taking a shell over from another window — or picking it up after a reload — is in the trail,
    // before it is answered: without a trail, it does not happen (D-03). The same connection
    // attaching again is not a new fact (S-88).
    if (this.broadcaster.watcherOf(entry.terminal.id) !== command.connection.connectionId) {
      await this.trail.attached(entry.terminal, command.connection);
    }
    // Cancels the detach grace, wherever it stood — reattaching inside or outside the window both
    // read the same way: somebody is watching again (D-06, B-11).
    entry.terminal.reattach();

    return {
      terminal: entry.terminal,
      snapshot: await entry.mirror.snapshot(),
      seq: this.broadcaster.currentSeq(entry.terminal.id),
    };
  }
}
