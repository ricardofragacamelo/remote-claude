import { constants } from 'node:fs';
import { access, readFile, realpath, stat } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { basename, isAbsolute } from 'node:path';

import type { ShellCatalog } from '@application/terminal';
import type { ExecutableState, ShellProfile } from '@domain/terminal';
import type { Logger } from '@shared/logging/logger';

/** Where `/etc/shells` is, and how the account's own shell is read — both swappable in a test. */
export interface ShellCatalogSources {
  readonly shellsFile: string;
  readonly accountShell: () => string | undefined;
}

/** The real machine's sources. */
export const SYSTEM_SHELL_SOURCES: ShellCatalogSources = {
  shellsFile: '/etc/shells',
  accountShell: () => userInfo().shell ?? undefined,
};

/** What a shell without an account entry falls back to — every POSIX machine has one. */
const FALLBACK_SHELL = '/bin/sh';

/** A login shell rereads the user's profile — what gives the user back their own environment (B-07). */
const LOGIN_ARGS: readonly string[] = ['-l'];

/**
 * How many detected shells are offered at most — with the account's and the 32 custom ones, the list
 * stays inside the 64 the contract allows (`terminal-profiles.schema.json`).
 */
const MAX_DETECTED = 31;

/**
 * Reads the shells of this machine (plan 12, B-14, D-13): the OS account's own, then the ones
 * `/etc/shells` lists, kept only if they exist and are executable, and one per real executable —
 * `/bin/bash` and `/usr/bin/bash` are the same program on a merged `/usr`, and offering both would be
 * offering one shell twice.
 */
export class NodeShellCatalog implements ShellCatalog {
  constructor(
    private readonly logger: Logger,
    private readonly sources: ShellCatalogSources = SYSTEM_SHELL_SOURCES,
  ) {}

  async builtIn(): Promise<readonly ShellProfile[]> {
    const accountPath = this.sources.accountShell() ?? FALLBACK_SHELL;
    const seen = new Set<string>([await this.realOf(accountPath)]);
    const names = new Set<string>([basename(accountPath)]);
    const profiles: ShellProfile[] = [
      { name: basename(accountPath), path: accountPath, args: LOGIN_ARGS, source: 'account' },
    ];

    for (const path of await this.listed()) {
      if (profiles.length > MAX_DETECTED || (await this.stateOf(path)) !== 'executable') {
        continue;
      }

      const real = await this.realOf(path);
      if (seen.has(real)) {
        continue;
      }
      seen.add(real);

      // Two distinct programs with the same file name (`/usr/local/bin/bash` beside the system's)
      // keep the full path as the second one's name — a name is what `terminal.open` asks for.
      const name = names.has(basename(path)) ? path : basename(path);
      names.add(name);
      profiles.push({ name, path, args: LOGIN_ARGS, source: 'detected' });
    }

    this.logger.debug(
      {
        op: 'terminal.shells.detect',
        layer: 'adapter',
        module: 'terminal',
        count: profiles.length,
      },
      'shell profiles detected',
    );

    return profiles;
  }

  async stateOf(path: string): Promise<ExecutableState> {
    try {
      const info = await stat(path);
      if (!info.isFile()) {
        return 'notExecutable';
      }
      await access(path, constants.X_OK);
      return 'executable';
    } catch (error) {
      return (error as NodeJS.ErrnoException).code === 'EACCES' ? 'notExecutable' : 'missing';
    }
  }

  /** The absolute paths `/etc/shells` lists, comments and blanks left out; none without the file. */
  private async listed(): Promise<readonly string[]> {
    let text: string;
    try {
      text = await readFile(this.sources.shellsFile, 'utf8');
    } catch (error) {
      this.logger.debug(
        {
          op: 'terminal.shells.read',
          layer: 'adapter',
          module: 'terminal',
          file: this.sources.shellsFile,
          code: (error as NodeJS.ErrnoException).code,
        },
        'no shells file — only the account shell is offered',
      );
      return [];
    }

    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '' && !line.startsWith('#') && isAbsolute(line));
  }

  /** The real path, or the path itself when it cannot be resolved. */
  private async realOf(path: string): Promise<string> {
    try {
      return await realpath(path);
    } catch (error) {
      this.logger.debug(
        {
          op: 'terminal.shells.realpath',
          layer: 'adapter',
          module: 'terminal',
          path,
          code: (error as NodeJS.ErrnoException).code,
        },
        'shell path does not resolve — compared as written',
      );
      return path;
    }
  }
}
