/** The colours of a terminal, as the view takes them. */
export interface TerminalTheme {
  readonly background: string;
  readonly foreground: string;
  readonly cursor: string;
  readonly cursorAccent: string;
  readonly selectionBackground: string;
  readonly black: string;
  readonly red: string;
  readonly green: string;
  readonly yellow: string;
  readonly blue: string;
  readonly magenta: string;
  readonly cyan: string;
  readonly white: string;
  readonly brightBlack: string;
  readonly brightRed: string;
  readonly brightGreen: string;
  readonly brightYellow: string;
  readonly brightBlue: string;
  readonly brightMagenta: string;
  readonly brightCyan: string;
  readonly brightWhite: string;
}

/**
 * Which token of the theme each colour of the terminal is drawn with — roles, never literal
 * colours (docs/architecture/web/03-ui-system.md#tema): switching the theme repaints them (S-133).
 */
export const THEME_TOKENS: Readonly<Record<keyof TerminalTheme, string>> = {
  background: '--background',
  foreground: '--foreground',
  cursor: '--primary',
  cursorAccent: '--background',
  selectionBackground: '--accent',
  black: '--foreground',
  red: '--destructive',
  green: '--success',
  yellow: '--warning',
  blue: '--primary',
  magenta: '--primary',
  cyan: '--ring',
  white: '--muted-foreground',
  brightBlack: '--muted-foreground',
  brightRed: '--destructive',
  brightGreen: '--success',
  brightYellow: '--warning',
  brightBlue: '--primary',
  brightMagenta: '--primary',
  brightCyan: '--ring',
  brightWhite: '--foreground',
};

/** The terminal's colours, read from the tokens the page has on now. */
export function themeFromTokens(
  read: (token: string) => string = (token) =>
    getComputedStyle(document.documentElement).getPropertyValue(token).trim(),
): TerminalTheme {
  return Object.fromEntries(
    Object.entries(THEME_TOKENS).map(([key, token]) => [key, read(token)]),
  ) as unknown as TerminalTheme;
}
