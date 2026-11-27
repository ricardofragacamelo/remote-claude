import type { ProcessMarkerSet } from './process-marker';

/**
 * The mark every terminal's shell carries — its own, never {@link import('./process-marker').PROCESS_MARKER}
 * (plan 12, S-45): that mark says "an agent started this," and a terminal is the opposite — a
 * human's own shell, in a place a human runs `env` and reads it. The orphan sweep of B-11 looks
 * for this mark instead of the agent's, which is also how it tells a leftover shell from a leftover
 * agent subprocess.
 */
export const TERMINAL_MARKER = {
  /** Present, with {@link TERMINAL_OWNER_VALUE}, on every shell the terminal opens. */
  owner: 'REMOTE_CLAUDE_TERMINAL_OWNER',

  /** The pid of the backend that spawned it — what makes an orphan found by the mark, not the name. */
  parentPid: 'REMOTE_CLAUDE_TERMINAL_PARENT_PID',
} as const;

/** The value of the owner variable. A variable merely named the same is not enough. */
export const TERMINAL_OWNER_VALUE = 'remote-claude-terminal';

/** The terminal's own mark, as a {@link ProcessMarkerSet} — what the orphan sweep also looks for (B-11). */
export const TERMINAL_MARKER_SET: ProcessMarkerSet = {
  ownerKey: TERMINAL_MARKER.owner,
  ownerValue: TERMINAL_OWNER_VALUE,
  parentPidKey: TERMINAL_MARKER.parentPid,
};

/**
 * The variable names the terminal's shell is allowed to inherit from the machine (plan 12, B-07).
 *
 * An allow list, and not {@link import('./host-environment').hostEnvironment}'s deny list, on
 * purpose: the terminal opens a **login shell**, which rereads the user's own profile and recovers
 * everything a normal login gives it — an agent's own API key, a proxy, a CA bundle, cloud
 * credentials — without this list naming any of them. What this list is for is the opposite
 * question: which of the machine's own variables survive long enough to still be there when the
 * profile runs.
 */
const ALLOWED_NAMES = new Set([
  'PATH',
  'HOME',
  'USER',
  'LOGNAME',
  'SHELL',
  'LANG',
  'TZ',
  'TMPDIR',
  'SSH_AUTH_SOCK',
]);

/** Prefixes allowed through in full — locale categories and the XDG base directories. */
const ALLOWED_PREFIXES = ['LC_', 'XDG_'];

/** Whether a variable name is one the terminal's shell may inherit. */
function isAllowedInTerminal(name: string): boolean {
  return ALLOWED_NAMES.has(name) || ALLOWED_PREFIXES.some((prefix) => name.startsWith(prefix));
}

/** What a fallback supplies when the machine's own environment names none. */
export interface TerminalEnvironmentFallback {
  /** The OS account's home directory — `os.userInfo().homedir`, read by the adapter, not here. */
  readonly accountHome: string;

  /** The pid of the backend process spawning the shell. */
  readonly parentPid: number;
}

/**
 * The environment a terminal's shell is started with: the allowed slice of the machine's own,
 * plus what the terminal always sets for itself (plan 12, B-07).
 *
 * A pure function — the fallback home and the parent pid are read by the caller, never by this
 * one, so a test never touches the real filesystem or the real process table to exercise it.
 *
 * @param machine the environment the backend process itself runs under
 * @param fallback the account home and parent pid this shell is opened for
 * @param integration what the shell integration's own scripts read (B-15) — set after the allow
 *   list, and never able to replace the terminal's marks or its `TERM`
 */
export function terminalEnvironment(
  machine: Readonly<Record<string, string | undefined>>,
  fallback: TerminalEnvironmentFallback,
  integration: Readonly<Record<string, string>> = {},
): Record<string, string | undefined> {
  const allowed = Object.fromEntries(
    Object.entries(machine).filter(([name]) => isAllowedInTerminal(name)),
  );

  return {
    ...allowed,
    ...integration,
    // A base without a locale or a home still opens — `C.UTF-8` is the one encoding every xterm
    // this product supports agrees on, and the account's own home is never actually absent.
    LANG: allowed['LANG'] ?? 'C.UTF-8',
    HOME: allowed['HOME'] ?? fallback.accountHome,
    TERM: 'xterm-256color',
    COLORTERM: 'truecolor',
    [TERMINAL_MARKER.owner]: TERMINAL_OWNER_VALUE,
    [TERMINAL_MARKER.parentPid]: String(fallback.parentPid),
  };
}
