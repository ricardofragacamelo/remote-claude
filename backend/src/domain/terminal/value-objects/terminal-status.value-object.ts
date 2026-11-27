/**
 * Where a terminal stands.
 *
 * `detached` is the one that matters: the shell is alive and nobody is watching it, which is
 * exactly the state the detach grace period (plan 12, D-06/B-11) measures from. See
 * docs/architecture/backend/03-modules.md#terminal.
 */
export const TERMINAL_STATUSES = ['starting', 'running', 'detached', 'exited'] as const;

export type TerminalStatus = (typeof TERMINAL_STATUSES)[number];

/**
 * Every transition the machine allows.
 *
 * `exited` is terminal and has no row — a PTY that has exited does not come back; opening again
 * means a new terminal, with a new id.
 */
export const ALLOWED_TERMINAL_TRANSITIONS: Readonly<
  Record<TerminalStatus, readonly TerminalStatus[]>
> = {
  // A spawn that fails goes straight to `exited`; it never had a connection watching it.
  starting: ['running', 'exited'],
  // Losing the one connection that watches it is `detached`, not `exited` — the shell itself
  // keeps running (D-06); gaining one back is the same edge in reverse.
  running: ['detached', 'exited'],
  detached: ['running', 'exited'],
  exited: [],
};

/** Whether the machine may move from `from` to `to`. Staying put is never a transition. */
export function canTransitionTerminal(from: TerminalStatus, to: TerminalStatus): boolean {
  return ALLOWED_TERMINAL_TRANSITIONS[from].includes(to);
}
