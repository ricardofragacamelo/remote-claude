import type { TerminalViewFactory } from '../types/view';

/**
 * xterm.js is a chunk of its own, loaded by the first terminal the panel shows — never part of the
 * first page (plan 12, D-11).
 */
const XTERM: TerminalViewFactory = (events, options) =>
  import('./xterm-view').then((module) => module.createXtermView(events, options));

let factory: TerminalViewFactory = XTERM;

/** Makes the view of a terminal. */
export const createView: TerminalViewFactory = (events, options) => factory(events, options);

/**
 * Stands another view in — what jsdom tests do, where xterm.js cannot draw — or, with nothing,
 * puts xterm.js back.
 */
export function setViewFactory(next: TerminalViewFactory = XTERM): void {
  factory = next;
}
