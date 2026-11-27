import { accessSync, constants as fsConstants, statSync } from 'node:fs';
import { constants as signalConstants, userInfo } from 'node:os';

import type { IPty } from 'node-pty';

import type { PtyExit, PtyHandle, PtyPort, PtySpawnOptions } from '@application/terminal';
import type { Logger } from '@shared/logging/logger';
import { terminalEnvironment } from '@shared/process/terminal-environment';
import { FrameCoalescer } from './frame-coalescer';
import { SHELL_INTEGRATION_DIR, shellIntegrationFor } from './shell-integration';

/** How long output is coalesced before going out as `terminal.output`, and the ceiling per frame. */
export interface PtyFlowSettings {
  readonly coalesceWindowMs: number;
  readonly maxFrameBytes: number;
}

/** A subscriber and how to stop being one — the shape every `on*` method of {@link PtyHandle} answers. */
type Unsubscribe = () => void;

/**
 * How often the foreground process is polled.
 *
 * `node-pty` raises no event for it changing — checking only when output happens to arrive would
 * miss any command that runs silently (`sleep`, most of what actually takes a while), so this
 * runs on its own clock instead, independent of data flow.
 */
const TITLE_POLL_MS = 200;

/** Reverse lookup of `node:os`'s numeric signal constants, to name what killed a process. */
const SIGNAL_NAMES: ReadonlyMap<number, string> = new Map(
  Object.entries(signalConstants.signals).map(([name, value]) => [value, name]),
);

/** Whether `code` means "no signal" — `node-pty` reports `0`, not `undefined`, for a plain exit. */
function isNoSignal(code: number | undefined): boolean {
  return code === undefined || code === 0;
}

/** The name of `code`, or `null` when it means no signal ended the process. */
function signalNameOf(code: number | undefined): string | null {
  return isNoSignal(code) ? null : (SIGNAL_NAMES.get(code as number) ?? `signal ${String(code)}`);
}

/** Throws unless `path` is a regular file this process may execute. */
function assertExecutable(path: string): void {
  if (!statSync(path).isFile()) {
    throw new Error(`${path} is not a file`);
  }
  accessSync(path, fsConstants.X_OK);
}

/** One spawned PTY, wrapping `node-pty`'s own handle with coalescing, title polling and a kill deadline. */
class NodePtyHandle implements PtyHandle {
  private readonly coalescer: FrameCoalescer;
  private readonly dataListeners = new Set<(data: string) => void>();
  private readonly titleListeners = new Set<(title: string) => void>();
  private readonly exitListeners = new Set<(exit: PtyExit) => void>();
  private lastTitle: string;
  private killTimer: NodeJS.Timeout | null = null;
  private readonly titleTimer: NodeJS.Timeout;
  private exited = false;

  constructor(
    private readonly pty: IPty,
    flow: PtyFlowSettings,
    private readonly logger: Logger,
  ) {
    this.lastTitle = this.pty.process;
    this.coalescer = new FrameCoalescer(flow.coalesceWindowMs, flow.maxFrameBytes, (chunk) => {
      for (const listener of this.dataListeners) {
        listener(chunk);
      }
    });

    this.pty.onData((data) => {
      this.coalescer.push(data);
    });

    this.titleTimer = setInterval(() => this.checkTitle(), TITLE_POLL_MS);

    this.pty.onExit(({ exitCode, signal }) => {
      this.exited = true;
      this.clearKillTimer();
      clearInterval(this.titleTimer);
      this.coalescer.dispose();

      const exit: PtyExit = {
        code: isNoSignal(signal) ? exitCode : null,
        signal: signalNameOf(signal),
      };
      this.logger.debug(
        {
          op: 'terminal.pty.exit',
          layer: 'adapter',
          module: 'terminal',
          pid: this.pid,
          code: exit.code,
          signal: exit.signal,
        },
        'pty exited',
      );

      for (const listener of this.exitListeners) {
        listener(exit);
      }
    });
  }

  get pid(): number {
    return this.pty.pid;
  }

  write(data: string): void {
    this.pty.write(data);
  }

  resize(cols: number, rows: number): void {
    this.pty.resize(cols, rows);
  }

  /** Stops reading the PTY, and holds what was already read — nothing goes out until `resume`. */
  pause(): void {
    this.pty.pause();
    this.coalescer.hold();
  }

  resume(): void {
    this.coalescer.release();
    this.pty.resume();
  }

  /**
   * Ending a terminal already gone is `command.accepted`, never a throw (plan 12, B-09, S-…): the
   * guard is this flag, flipped by `onExit` — never a `try`/`catch` around `node-pty`'s own
   * `kill()`, which does not throw for a process already gone.
   */
  close(killAfterMs: number): void {
    if (this.exited) {
      return;
    }

    // `kill()` defaults to SIGHUP to the process group — what a user's own detached job
    // (`nohup`, `setsid`) is not part of, and so survives (ADR-017).
    this.pty.kill();

    this.killTimer = setTimeout(() => {
      this.killTimer = null;
      this.pty.kill('SIGKILL');
    }, killAfterMs);
  }

  onData(listener: (data: string) => void): Unsubscribe {
    this.dataListeners.add(listener);
    return () => this.dataListeners.delete(listener);
  }

  onTitleChanged(listener: (title: string) => void): Unsubscribe {
    this.titleListeners.add(listener);
    return () => this.titleListeners.delete(listener);
  }

  onExit(listener: (exit: PtyExit) => void): Unsubscribe {
    this.exitListeners.add(listener);
    return () => this.exitListeners.delete(listener);
  }

  /** `node-pty` has no change event for the foreground process — checked on every data event. */
  private checkTitle(): void {
    const title = this.pty.process;
    if (title === this.lastTitle) {
      return;
    }

    this.lastTitle = title;
    for (const listener of this.titleListeners) {
      listener(title);
    }
  }

  private clearKillTimer(): void {
    if (this.killTimer !== null) {
      clearTimeout(this.killTimer);
      this.killTimer = null;
    }
  }
}

/**
 * Spawns a shell behind `node-pty` (plan 12, B-08) — the one adapter `dependency-cruiser`'s
 * `node-pty-is-isolated` rule lets import it.
 *
 * `node-pty` is loaded dynamically, by {@link NodePtyAdapter.create}, and only when the terminal is
 * enabled for somebody: a backend with it switched off for everyone never requires the native
 * module at all, and one that is enabled but cannot load it never finishes booting (D-04).
 */
export class NodePtyAdapter implements PtyPort {
  private constructor(
    private readonly pty: typeof import('node-pty'),
    private readonly flow: PtyFlowSettings,
    private readonly logger: Logger,
    private readonly scriptsDir: string,
  ) {}

  /**
   * @throws whatever `import('node-pty')` throws — a missing or unbuildable native module stops
   *   the boot, same as any other configuration this product cannot honour (D-04).
   */
  static async create(
    flow: PtyFlowSettings,
    logger: Logger,
    scriptsDir: string = SHELL_INTEGRATION_DIR,
  ): Promise<NodePtyAdapter> {
    const pty = await import('node-pty');
    return new NodePtyAdapter(pty, flow, logger, scriptsDir);
  }

  /**
   * @throws when the shell is not an executable file — `node-pty` itself would fork, fail `execvp`,
   *   and hand back a terminal that dies at once with code 1; a throw here is what lets the open
   *   refuse instead, with `spawnFailed` in the trail and nothing in the registry (S-52)
   */
  start(options: PtySpawnOptions): PtyHandle {
    assertExecutable(options.shell);

    const integration = shellIntegrationFor(
      options.shell,
      options.args,
      options.shellIntegration,
      this.scriptsDir,
      process.env,
    );
    const handle = this.pty.spawn(options.shell, [...integration.args], {
      name: 'xterm-256color',
      cols: options.cols,
      rows: options.rows,
      cwd: options.cwd,
      env: terminalEnvironment(
        process.env,
        { accountHome: userInfo().homedir, parentPid: process.pid },
        integration.env,
      ),
      encoding: 'utf8',
    });

    this.logger.debug(
      {
        op: 'terminal.pty.spawn',
        layer: 'adapter',
        module: 'terminal',
        pid: handle.pid,
        shell: options.shell,
        shellIntegration: integration.injected,
        cols: options.cols,
        rows: options.rows,
      },
      'pty spawned',
    );

    return new NodePtyHandle(handle, this.flow, this.logger);
  }
}
