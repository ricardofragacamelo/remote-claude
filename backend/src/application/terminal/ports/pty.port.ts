/**
 * What spawning a shell needs, from the one adapter that knows what a PTY is.
 *
 * No `env` here: the adapter reads `process.env` and the OS account's home itself, through
 * `terminalEnvironment()`, the same way the engine adapters read their own subprocess's
 * environment — the spawn is the one place a mistake would reach the shell, so it is also the one
 * place this product trusts to have filtered it (plan 12, B-07, S-46), never a caller that merely
 * promises it already did.
 */
export interface PtySpawnOptions {
  /** Absolute path of the shell executable. */
  readonly shell: string;
  readonly args: readonly string[];
  /** The resolved, real, existing directory the shell is born in (`ResolveWorkspaceUseCase`). */
  readonly cwd: string;
  readonly cols: number;
  readonly rows: number;
  /**
   * Whether bash, zsh and fish are started with the OSC 633 marks (B-15, D-12). Cooperative, for
   * the screen only: the backend never reads what the marks carry.
   */
  readonly shellIntegration: boolean;
}

/** How the process ended. */
export interface PtyExit {
  readonly code: number | null;
  readonly signal: string | null;
}

/** A live PTY, behind the one adapter that imports the native module. */
export interface PtyHandle {
  readonly pid: number;

  write(data: string): void;
  resize(cols: number, rows: number): void;

  /** Pauses delivering output — the mechanism a watcher of a slow socket calls into (B-10). */
  pause(): void;

  /** Resumes delivering output. */
  resume(): void;

  /**
   * Ends the process: `SIGHUP` to its group now, `SIGKILL` if it has not exited within
   * `killAfterMs`. What the user detached on their own (`nohup`, `setsid`) is not in this group
   * and survives, as the ADR-017 says every terminal's close does.
   */
  close(killAfterMs: number): void;

  /** Bytes the shell produced, coalesced over a short window (D-05) — never raw per-read calls. */
  readonly onData: (listener: (data: string) => void) => () => void;

  /** The foreground process changed — what names the tab and the close confirmation. */
  readonly onTitleChanged: (listener: (title: string) => void) => () => void;

  readonly onExit: (listener: (exit: PtyExit) => void) => () => void;
}

/**
 * Spawns a shell behind a pseudo-terminal.
 *
 * The only port `node-pty` implements (plan 12, B-08) — `dependency-cruiser`'s
 * `node-pty-is-isolated` confines the native import to the one adapter behind it.
 */
export interface PtyPort {
  start(options: PtySpawnOptions): PtyHandle;
}

export const PTY_PORT = Symbol('PtyPort');
