/** The most text the terminal hands the agent in one go — the contract's `content` ceiling. */
export const CONTEXT_CEILING = 16_384;

/** How many lines "the last lines" are, when nothing is selected. */
export const CONTEXT_LINES = 50;

/** What goes to the agent's prompt from a terminal (plan 12, B-19, S-148). */
export interface TerminalContext {
  readonly content: string;

  /** Whether the start was cut to stay under the ceiling — the end is what matters in a terminal. */
  readonly truncated: boolean;
  readonly source: 'selection' | 'lastLines';
}

/**
 * The selection — or, with nothing selected, the last lines that are not blank — never above the
 * ceiling: the end is kept, because that is where a build or a test says how it went. `null` with
 * nothing to give.
 */
export function terminalContext(
  selection: string,
  lines: readonly string[],
  ceiling = CONTEXT_CEILING,
): TerminalContext | null {
  const fromSelection = selection.trim() !== '';
  const lastNonBlank = lines.findLastIndex((line) => line.trim() !== '');
  const whole = fromSelection
    ? selection
    : lines.slice(Math.max(0, lastNonBlank + 1 - CONTEXT_LINES), lastNonBlank + 1).join('\n');

  if (whole.trim() === '') {
    return null;
  }

  const truncated = whole.length > ceiling;

  return {
    content: truncated ? whole.slice(-ceiling) : whole,
    truncated,
    source: fromSelection ? 'selection' : 'lastLines',
  };
}
