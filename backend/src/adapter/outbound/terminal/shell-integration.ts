import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Where the scripts of the integration live, beside this file. */
export const SHELL_INTEGRATION_DIR = fileURLToPath(new URL('./shell-integration', import.meta.url));

/** Which shell got the integration, or `null` when it was not injected. */
export type IntegratedShell = 'bash' | 'zsh' | 'fish';

/** How a spawn changes to carry the integration. */
export interface ShellIntegrationPlan {
  readonly args: readonly string[];
  /** Variables the integration's own scripts read — set on top of the filtered environment. */
  readonly env: Readonly<Record<string, string>>;
  readonly injected: IntegratedShell | null;
}

/** The arguments of a profile that still leave bash free to take `--init-file`. */
const BASH_PLAIN_ARGS = new Set(['-l', '--login', '-i']);

/** Where fish looks for vendor configuration when XDG_DATA_DIRS is not set. */
const XDG_DATA_DIRS_DEFAULT = '/usr/local/share:/usr/share';

/** The shell's own name — `-bash` (a login argv[0]) and `/usr/bin/bash` both read `bash`. */
function shellName(shell: string): string {
  return basename(shell).replace(/^-/, '');
}

/**
 * How a shell is started with the OSC 633 marks of the integration (plan 12, B-15, D-12):
 *
 * - **bash** — `--init-file` with our script, which reads the user's startup files first (the login
 *   ones when the profile asked for a login shell, told through `REMOTE_CLAUDE_SHELL_LOGIN`, which
 *   the script unsets). Only for a profile whose arguments are the plain login/interactive flags: a
 *   profile with arguments of its own is left exactly as the user wrote it.
 * - **zsh** — `ZDOTDIR` pointing at our startup files, each of which reads the user's own first.
 * - **fish** — our directory first in `XDG_DATA_DIRS`, where fish finds vendor configuration.
 * - anything else (`sh`, `dash`, `rbash`), or integration turned off — the spawn as it was, no error
 *   (S-118, S-119).
 *
 * Pure: the scripts' directory and the machine's environment (for its `XDG_DATA_DIRS`) are handed in.
 */
export function shellIntegrationFor(
  shell: string,
  args: readonly string[],
  enabled: boolean,
  scriptsDir: string,
  machine: Readonly<Record<string, string | undefined>>,
): ShellIntegrationPlan {
  const untouched: ShellIntegrationPlan = { args, env: {}, injected: null };
  if (!enabled) {
    return untouched;
  }

  switch (shellName(shell)) {
    case 'bash': {
      if (!args.every((arg) => BASH_PLAIN_ARGS.has(arg))) {
        return untouched;
      }
      const login = args.includes('-l') || args.includes('--login');
      return {
        args: ['--init-file', `${scriptsDir}/bash/rc.bash`, '-i'],
        env: login ? { REMOTE_CLAUDE_SHELL_LOGIN: '1' } : {},
        injected: 'bash',
      };
    }
    case 'zsh':
      return { args, env: { ZDOTDIR: `${scriptsDir}/zsh` }, injected: 'zsh' };
    case 'fish':
      return {
        args,
        env: {
          XDG_DATA_DIRS: `${scriptsDir}/fish-data:${machine['XDG_DATA_DIRS'] ?? XDG_DATA_DIRS_DEFAULT}`,
        },
        injected: 'fish',
      };
    default:
      return untouched;
  }
}
