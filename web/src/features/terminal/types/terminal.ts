import type {
  TerminalListPayloadTerminalsItem,
  TerminalProfilesPayloadProfilesItem,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';

/** One live terminal of the caller in a folder, as `GET /terminals` lists it — the contract's own. */
export type ListedTerminal = TerminalListPayloadTerminalsItem;

/** What the panel asks before it attaches or opens anything (plan 12, `GET /terminals`). */
export interface TerminalListing {
  readonly terminals: readonly ListedTerminal[];

  /** Whether the terminal is on for this user at all — the machine's allowlist file decides. */
  readonly enabled: boolean;

  /**
   * Until when this sign-in still counts as recent — `null` when it did not count as recent when
   * the answer arrived, or never does (D-02).
   */
  readonly stepUpUntil: string | null;
  readonly maxPerUser: number;
  readonly maxConcurrent: number;
}

/** One shell profile: the account's shell, one of `/etc/shells`, or the person's own (D-13). */
export type ShellProfile = TerminalProfilesPayloadProfilesItem;

/** The person's shell profiles, kept on the server (D-13). */
export interface TerminalProfiles {
  readonly profiles: readonly ShellProfile[];

  /** `null` is the account's own shell. */
  readonly defaultProfile: string | null;

  /** Whether bash, zsh and fish are born with the command marks (D-12). */
  readonly shellIntegration: boolean;
}

/** A custom profile as the person writes it — the only kind the server keeps. */
export interface CustomProfileInput {
  readonly name: string;
  readonly path: string;
  readonly args: readonly string[];
}

/** What `PUT /terminals/profiles` takes. */
export interface ProfilesInput {
  readonly custom: readonly CustomProfileInput[];
  readonly defaultProfile: string | null;
  readonly shellIntegration: boolean;
}

/** Why a shell ended, as `terminal.exited` said. */
export type ExitReason =
  'processExited' | 'closedByUser' | 'idleTimeout' | 'viewerGone' | 'disabled' | 'shutdown';

/** How a shell ended. */
export interface TerminalExit {
  readonly code: number | null;
  readonly signal: string | null;
  readonly reason: ExitReason;
}

/**
 * Where a terminal of the panel stands.
 *
 * `connecting` waits for the answer to an open or an attach; `live` takes keys; `detached` was taken
 * by another window (`terminal.detached`) and offers to bring it back; `exited` is gone, with why.
 */
export type TerminalStatus = 'connecting' | 'live' | 'detached' | 'exited';

/** The icons a person can give a terminal — lucide's, by a name of ours. */
export const TERMINAL_ICONS = ['terminal', 'server', 'code', 'bug', 'rocket', 'database'] as const;

export type TerminalIcon = (typeof TERMINAL_ICONS)[number];

/** The colours a person can give a terminal — roles of the theme, never literal colours (web/03). */
export const TERMINAL_COLORS = ['default', 'primary', 'success', 'warning', 'destructive'] as const;

export type TerminalColor = (typeof TERMINAL_COLORS)[number];

/** One terminal of a folder tab's panel. */
export interface PanelTerminal {
  /** The server's id — `null` while the open has not been answered yet. */
  readonly terminalId: string | null;

  /** Ours, from the moment the person asked: what the panel keys a terminal by. */
  readonly key: string;
  readonly profile: string | null;
  readonly status: TerminalStatus;

  /** What the shell or the program set as its title (`terminal.titleChanged`). */
  readonly title: string | null;

  /** The program in the foreground, for the close confirmation — `null` while the shell is idle. */
  readonly process: string | null;

  /** What the person called it — wins over {@link title} once set. */
  readonly name: string | null;
  readonly icon: TerminalIcon;
  readonly color: TerminalColor;

  /** The group it is drawn in — terminals of one group are side by side. */
  readonly group: string;

  /** How it ended, once {@link status} is `exited`. */
  readonly exit: TerminalExit | null;

  /** It came back after the socket did — said discreetly, once (S-153). */
  readonly reconnected: boolean;

  /** The open or the attach was refused. */
  readonly error: AppError | null;
}

/** What the panel draws when it cannot show terminals. */
export type PanelRefusal =
  | { readonly kind: 'disabled' }
  | { readonly kind: 'stepUp'; readonly maxAgeSeconds: number }
  | { readonly kind: 'limit'; readonly limit: number }
  | { readonly kind: 'failed'; readonly error: AppError };

/** The visitor's own preferences of the terminal — this browser's, never the server's. */
export interface TerminalPreferences {
  readonly fontSize: number;
  readonly fontFamily: 'code' | 'system';
  readonly cursorStyle: 'block' | 'bar' | 'underline';
  readonly cursorBlink: boolean;
  readonly scrollback: number;
  readonly copyOnSelect: boolean;
  readonly pasteWarning: boolean;
}

/** One command the shell integration marked (D-12): where it starts, and how it ended. */
export interface CommandMark {
  readonly id: number;

  /** The command line, as the shell reported it — `null` when it did not. */
  readonly commandLine: string | null;

  /** `null` while it runs. */
  readonly exitCode: number | null;
}
