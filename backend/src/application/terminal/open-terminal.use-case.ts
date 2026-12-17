import type { Principal, UserId } from '@domain/auth';
import type { Clock, IdGenerator } from '@domain/shared';
import {
  assertTerminalCanOpen,
  assertValidTerminalDimensions,
  Terminal,
  TerminalId,
  TerminalSpawnFailedError,
} from '@domain/terminal';
import type { ResolveWorkspaceUseCase } from '@application/workspace';
import type { Scheduler } from '@application/shared';
import type { PtyHandle, PtyPort } from './ports/pty.port';
import type { TerminalAllowlistSource } from './ports/terminal-allowlist.port';
import type { TerminalBroadcaster } from './ports/terminal-broadcaster.port';
import type { TerminalMirror, TerminalMirrorPort } from './ports/terminal-mirror.port';
import { END_TERMINAL_KILL_AFTER_MS, TerminalEnder } from './terminal-ender';
import type { LiveTerminal, TerminalRegistry } from './terminal-registry';
import { TerminalFlowControl, type TerminalFlowSettings } from './terminal-flow-control';
import type { ResolvedShellProfile } from './terminal-profiles.use-cases';
import type { TerminalConnection, TerminalTrail } from './terminal-trail';

/** What opening a terminal needs from the caller. */
export interface OpenTerminalCommand {
  readonly principal: Principal;
  /** The socket asking — what `terminal.opened` in the trail says about "from where" (D-03). */
  readonly connection: TerminalConnection;
  readonly folder: string;
  /** A profile name; absent uses the caller's default (B-14). */
  readonly profile?: string;
  readonly cols: number;
  readonly rows: number;
}

/** A terminal a `terminal.open` answered with. */
export interface OpenedTerminal {
  readonly terminal: Terminal;
}

/** Which shell a `terminal.open` starts — `ResolveTerminalProfileUseCase`, seen from here. */
export interface TerminalProfileResolver {
  execute(userId: UserId, named: string | undefined): Promise<ResolvedShellProfile>;
}

/** What the open needs beyond the PTY itself — the profile, the trail. */
export interface OpenTerminalCollaborators {
  readonly profiles: TerminalProfileResolver;
  readonly trail: TerminalTrail;
}

/** The bytes of a UTF-8 string — what the trail counts, never what it keeps (D-03). */
function byteLength(data: string): number {
  return Buffer.byteLength(data, 'utf8');
}

/**
 * Opens a terminal on a workspace — a shell, behind a PTY, this installation now tracks (plan 12,
 * F1 · B-09).
 *
 * The order mirrors {@link import('@application/session').StartSessionUseCase}'s own, for the same
 * reason: the cheapest, least-destructive refusal comes first, and a slot is never spent on a
 * request that was always going to be turned away.
 *
 * 1. the three guards of `assertTerminalCanOpen` (interruptor → origin → step-up);
 * 2. the dimension ceiling `assertValidTerminalDimensions`, the one check the wire schema itself
 *    cannot express;
 * 3. the reservation — synchronous, before any `await`, so two opens of the same caller racing
 *    each other cannot both see a slot free (S-76);
 * 4. the workspace, resolved the same way a session's own `cwd` is, and the profile (B-14);
 * 5. `terminal.opened` in the trail — **before** the spawn: without a trail, no shell (B-12, S-100);
 * 6. the spawn — the one place the resolved `cwd` finally reaches a shell. A spawn that fails closes
 *    the trail with `spawnFailed` and leaves nothing in the registry (S-52).
 */
export class OpenTerminalUseCase {
  constructor(
    private readonly allowlist: TerminalAllowlistSource,
    private readonly workspaces: ResolveWorkspaceUseCase,
    private readonly registry: TerminalRegistry,
    private readonly pty: PtyPort,
    private readonly mirrors: TerminalMirrorPort,
    private readonly broadcaster: TerminalBroadcaster,
    private readonly ender: TerminalEnder,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly webClientId: string,
    /** The terminal's configuration in force — the step-up window changes on the settings screen. */
    private readonly terminal: { readonly stepUpWindowMs: number },
    private readonly scheduler: Scheduler,
    private readonly flow: TerminalFlowSettings,
    private readonly collaborators: OpenTerminalCollaborators,
  ) {}

  /**
   * @throws {import('@domain/terminal').TerminalDisabledError} the terminal is off for this user
   * @throws {import('@domain/terminal').TerminalWebOnlyError} the request did not come from the web
   * @throws {import('@domain/auth').StepUpRequiredError} no recent-enough credential
   * @throws {import('@domain/terminal').TerminalDimensionsInvalidError} past the ceiling
   * @throws {import('@domain/terminal').TerminalLimitReachedError} either ceiling is already at its limit
   * @throws {import('@domain/workspace').WorkspaceNotAllowedError} path outside every root
   * @throws {import('@domain/workspace').WorkspaceForbiddenError} path outside this user's own roots
   * @throws {import('@domain/terminal').TerminalUnknownProfileError} a profile that is none of the user's
   * @throws {import('@domain/terminal').TerminalProfileInvalidError} a custom profile gone from the disk
   * @throws whatever the trail throws — nothing was spawned
   * @throws {TerminalSpawnFailedError} `node-pty` refused to start the shell
   */
  async execute(command: OpenTerminalCommand): Promise<OpenedTerminal> {
    const userId = command.principal.userId;
    const now = this.clock.now();

    assertTerminalCanOpen(
      this.allowlist.allowsTerminal(userId.value),
      command.principal,
      this.webClientId,
      now,
      this.terminal.stepUpWindowMs,
    );
    assertValidTerminalDimensions(command.cols, command.rows);

    this.registry.reserve(userId);

    try {
      const resolved = await this.workspaces.execute(command.folder, userId);
      const profile = await this.collaborators.profiles.execute(userId, command.profile);

      const terminal = Terminal.open({
        id: TerminalId.create(this.ids.next()),
        ownerId: userId,
        folder: resolved.path,
        profile: profile.profile,
        shell: profile.shell,
        cols: command.cols,
        rows: command.rows,
        startedAt: now,
      });

      await this.collaborators.trail.opened(terminal, command.connection);

      const handle = this.startShell(terminal, profile);
      terminal.moveTo('running');

      const live = { terminal, handle, mirror: this.mirrors.create(command.cols, command.rows) };
      this.wire(live);
      this.registry.add(live, userId);

      // A reload racing this very open can revoke `userId` between the guard above and here — the
      // `await`s above are the only gap wide enough for one to land (S-13). Rather than refuse an
      // open that already passed every guard, the terminal opens and is immediately ended the same
      // way a reload ends an already-running one: nobody is left behind for a user who no longer has
      // the terminal.
      if (!this.allowlist.allowsTerminal(userId.value)) {
        this.ender.end(live, 'disabled', END_TERMINAL_KILL_AFTER_MS);
      }

      return { terminal };
    } catch (error) {
      this.registry.release(userId);
      throw error;
    }
  }

  /** The shell, started — or the trail closed with `spawnFailed`, and the failure thrown. */
  private startShell(terminal: Terminal, profile: ResolvedShellProfile): PtyHandle {
    try {
      return this.pty.start({
        shell: profile.shell,
        args: profile.args,
        cwd: terminal.folder.value,
        cols: terminal.cols,
        rows: terminal.rows,
        shellIntegration: profile.shellIntegration,
      });
    } catch (error) {
      this.collaborators.trail.closed(terminal, {
        code: null,
        signal: null,
        reason: 'spawnFailed',
        bytesIn: 0,
        bytesOut: 0,
      });
      throw new TerminalSpawnFailedError(error);
    }
  }

  /** The PTY's three streams, into the mirror, the broadcaster and the trail. */
  private wire(live: LiveTerminal): void {
    const { terminal, handle, mirror } = live;
    const flowControl = new TerminalFlowControl(
      terminal.id,
      handle,
      this.broadcaster,
      this.scheduler,
      this.flow,
    );

    handle.onData((data) => {
      this.forward(terminal, mirror, data);
      flowControl.afterPublish();
    });

    handle.onTitleChanged((title) => {
      // `node-pty` names only the foreground process today (B-08); `title` and `process` are
      // the same value until real OSC-set titles exist (D-12, later).
      this.broadcaster.publish(terminal.id, {
        type: 'terminal.titleChanged',
        payload: { terminalId: terminal.id.value, title, process: title },
      });
    });

    handle.onExit((exit) => {
      flowControl.dispose();
      this.finish(terminal, exit);
    });
  }

  /** One chunk of output: to the scrollback, to the one watcher, and counted — never kept. */
  private forward(terminal: Terminal, mirror: TerminalMirror, data: string): void {
    terminal.recordOutput(byteLength(data));
    mirror.write(data);
    this.broadcaster.publish(terminal.id, {
      type: 'terminal.output',
      payload: { terminalId: terminal.id.value, data },
    });
  }

  /**
   * The process is gone: the trail closes, and the one watcher hears why — once.
   *
   * The first reason sticks (`Terminal.exitWith` is idempotent) — a `close`, or a
   * `TerminalEnder.announce` (B-11: detach grace, idle TTL, a revoking reload, shutdown), already in
   * flight when the process actually dies keeps its own reason, never `processExited`. Whichever of
   * those ran first already told the one watcher why — telling it again here would put a second
   * `terminal.exited` on the wire for the same terminal. The trail, though, closes here and only here:
   * this is the one moment the process is known to be gone, whoever ended it (S-75: one line).
   */
  private finish(terminal: Terminal, exit: { code: number | null; signal: string | null }): void {
    const alreadyExited = terminal.isExited;
    terminal.exitWith({ code: exit.code, signal: exit.signal, reason: 'processExited' });

    // `exitWith` set it, on this call or an earlier one — `Terminal` never un-exits.
    const info = terminal.exit as NonNullable<typeof terminal.exit>;

    this.collaborators.trail.closed(terminal, {
      code: exit.code,
      signal: exit.signal,
      reason: info.reason,
      bytesIn: terminal.bytesIn,
      bytesOut: terminal.bytesOut,
    });

    if (alreadyExited) {
      return;
    }

    this.broadcaster.publish(terminal.id, {
      type: 'terminal.exited',
      payload: {
        terminalId: terminal.id.value,
        code: info.code,
        reason: info.reason,
        ...(info.signal === null ? {} : { signal: info.signal }),
      },
    });
  }
}
