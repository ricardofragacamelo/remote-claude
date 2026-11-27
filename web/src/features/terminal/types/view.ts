import type { FoundLink } from '../lib/links';
import type { TerminalTheme } from '../lib/terminal-theme';

/** How the view draws — the visitor's preferences and the theme on screen. */
export interface ViewOptions {
  readonly fontSize: number;
  readonly fontFamily: string;
  readonly cursorStyle: 'block' | 'bar' | 'underline';
  readonly cursorBlink: boolean;
  readonly scrollback: number;
  readonly theme: TerminalTheme;
}

/** How a find in the scrollback reads its query. */
export interface FindOptions {
  readonly regex: boolean;
  readonly caseSensitive: boolean;
  readonly wholeWord: boolean;
}

/** Where a find stands: the match on screen (from 0, `-1` for none) and how many there are. */
export interface FindResult {
  readonly index: number;
  readonly count: number;
}

/** A place in the scrollback the view keeps up to date as lines scroll away. */
export interface ViewMark {
  /** The line it is on now, from 0 — `-1` once it scrolled out of the scrollback. */
  line(): number;

  /** Draws it in the margin: how the command ended. */
  decorate(outcome: 'success' | 'failure'): void;
  dispose(): void;
}

/** What the view tells whoever holds it. */
export interface ViewEvents {
  /** What the person typed — or a paste the view was told to make. */
  data(data: string): void;

  /** A paste the person made: the view does not send it — the holder decides (S-131). */
  paste(text: string): void;

  /** A key press before the view handles it — `true` takes it from the shell. */
  key(event: KeyboardEvent): boolean;
  selectionChanged(): void;

  /** The data of an `OSC 633` — the shell integration (D-12). */
  shellSequence(data: string): void;
  findResults(result: FindResult): void;

  /** The links of a line, from 1 — asked as the pointer moves over it. */
  links(line: string): readonly FoundLink[];
  openLink(link: FoundLink): void;
}

/**
 * The terminal on screen, behind a port (plan 12, D-11): xterm.js in the browser — a chunk of its
 * own, loaded by the first terminal — and a fake in jsdom, which draws nothing. Everything around it
 * (the hooks, the services, the components) is ours and is tested against the fake; the real draw
 * is proven end to end.
 *
 * It lives as long as the terminal does, not as long as a component: the panel unmounts it when a
 * tab of it is not on screen and mounts it again, and what arrived meanwhile is in its buffer.
 */
export interface TerminalView {
  /** Puts it in a container — the first time draws it, the next ones move it. */
  mount(container: HTMLElement): void;

  /** Takes it out of the page, keeping everything. */
  unmount(): void;
  write(data: string): void;

  /** Forgets everything — before a snapshot is drawn again. */
  reset(): void;

  /** Empties the scrollback, as `clear` would — the shell is not told. */
  clear(): void;

  /** Fits the columns and rows to its container — `null` while it is not in one. */
  fit(): { readonly cols: number; readonly rows: number } | null;
  focus(): void;
  blur(): void;

  /** Sends a text as a paste — wrapped when the shell asked for bracketed paste. */
  paste(text: string): void;
  selection(): string;
  selectAll(): void;
  selectLines(start: number, end: number): void;

  /** Every line of the buffer, as text, oldest first. */
  lines(): readonly string[];

  /** Whether the program asked for bracketed paste (`ESC [ ? 2004 h`). */
  bracketedPaste(): boolean;
  setOptions(options: ViewOptions): void;
  find(query: string, options: FindOptions, direction: 'next' | 'previous'): void;
  clearFind(): void;

  /** A mark where the cursor is now — `null` when the view cannot keep one. */
  mark(): ViewMark | null;
  scrollToLine(line: number): void;
  dispose(): void;
}

/** What makes a view. */
export type TerminalViewFactory = (
  events: ViewEvents,
  options: ViewOptions,
) => Promise<TerminalView>;
