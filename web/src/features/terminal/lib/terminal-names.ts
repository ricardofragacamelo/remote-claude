import { Bug, Code, Database, Rocket, Server, SquareTerminal } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

import type { PanelTerminal, TerminalColor, TerminalIcon } from '../types/terminal';

/** The lucide icon of each icon a person can give a terminal. */
export const ICONS: Readonly<Record<TerminalIcon, LucideIcon>> = {
  terminal: SquareTerminal,
  server: Server,
  code: Code,
  bug: Bug,
  rocket: Rocket,
  database: Database,
};

/** The class of each colour — a role of the theme (web/03). */
export const COLOR_CLASS: Readonly<Record<TerminalColor, string>> = {
  default: 'text-current',
  primary: 'text-primary',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
};

/**
 * What a terminal is called on its tab: the name the person gave it, the title the shell set, or the
 * profile it was born with — `null` when it has none of them yet (the screen says "Terminal").
 */
export function terminalName(terminal: PanelTerminal): string | null {
  return terminal.name ?? terminal.title ?? terminal.profile;
}
