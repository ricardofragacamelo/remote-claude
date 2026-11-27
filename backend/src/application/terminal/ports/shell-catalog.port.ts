import type { ExecutableState, ShellProfile } from '@domain/terminal';

/**
 * What the machine offers as a shell (plan 12, B-14, D-13) — the one place the terminal reads
 * `/etc/shells`, the OS account's own shell, and whether a path is an executable.
 *
 * Asked again on every use, never cached: a shell installed or removed after boot is the next
 * open's answer, and a custom profile is validated against the disk as it is when it is saved
 * **and** when it is opened.
 */
export interface ShellCatalog {
  /**
   * The account's own shell first (`source: 'account'`), then the ones `/etc/shells` lists that
   * exist and are executable (`source: 'detected'`), one per real executable. Without
   * `/etc/shells`, or with it empty, only the account's shell.
   */
  builtIn(): Promise<readonly ShellProfile[]>;

  /** What the disk says about `path` right now. Never throws: an unreadable path is `missing`. */
  stateOf(path: string): Promise<ExecutableState>;
}

export const SHELL_CATALOG = Symbol('ShellCatalog');
