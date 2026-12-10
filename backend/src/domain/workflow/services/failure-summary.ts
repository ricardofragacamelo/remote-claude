/**
 * The summary of a verification's output (plan 34, B-12, D-13): the lines that say what failed and the
 * score, when the output is one of a runner this recognises — vitest/jest, pytest, `go test` —, and
 * the last lines otherwise. A short list on purpose: recognising wrong is worse than not recognising.
 *
 * Pure: the text in, the text out. The exit code decides whether it passed; this only says why not.
 */

/** How many lines of an output nobody recognised the summary keeps: the end, where the verdict is. */
export const SUMMARY_TAIL_LINES = 40;

/** The most lines of failures a summary keeps, before its score. */
const MAX_FAILURE_LINES = 40;

/** Colours and cursor moves a runner writes when it thinks a terminal reads it. */
const ANSI = new RegExp(`${String.fromCharCode(27)}\\[[0-9;?]*[A-Za-z]`, 'g');

interface Runner {
  readonly name: string;
  /** Whether the output is this runner's. */
  readonly recognises: (lines: readonly string[]) => boolean;
  /** A line that says a test failed. */
  readonly failure: (line: string) => boolean;
  /** A line that gives the score. */
  readonly score: (line: string) => boolean;
}

const RUNNERS: readonly Runner[] = [
  {
    name: 'vitest',
    recognises: (lines) =>
      lines.some((line) => /^\s*(Test Files|Tests)\s+.*\b(passed|failed)\b/.test(line)),
    failure: (line) => /^\s*(×|✕|✗|FAIL)\s/.test(line),
    score: (line) => /^\s*(Test Files|Tests)\s/.test(line),
  },
  {
    name: 'jest',
    recognises: (lines) => lines.some((line) => /^Tests:\s+.*\btotal\b/.test(line)),
    failure: (line) => /^\s*(✕|●|FAIL)\s/.test(line),
    score: (line) => /^(Test Suites|Tests):\s/.test(line),
  },
  {
    name: 'pytest',
    recognises: (lines) =>
      lines.some((line) => /^=+ .*\b(passed|failed|error)\b.* in [\d.]+s/.test(line)),
    failure: (line) => /^(FAILED|ERROR) /.test(line),
    score: (line) => /^=+ .*\b(passed|failed|error)\b.* in [\d.]+s/.test(line),
  },
  {
    name: 'go',
    recognises: (lines) => lines.some((line) => /^(ok|FAIL)\s+\S+\s+[\d.]+s/.test(line)),
    failure: (line) => /^\s*--- FAIL: /.test(line),
    score: (line) => /^(ok|FAIL)\s+\S+/.test(line),
  },
];

/** [text] as lines, without colours and without the empty ones at the end. */
function linesOf(text: string): string[] {
  const lines = text.replace(ANSI, '').replace(/\r\n?/g, '\n').split('\n');
  while (lines.length > 0 && lines.at(-1)?.trim() === '') {
    lines.pop();
  }
  return lines;
}

/** The runner whose output [lines] is, or `null`. */
export function runnerOf(lines: readonly string[]): string | null {
  return RUNNERS.find((runner) => runner.recognises(lines))?.name ?? null;
}

/** What [text] says went wrong: the failures and the score of a runner, or the last lines (S-58, S-59). */
export function failureSummary(text: string): string {
  const lines = linesOf(text);
  const runner = RUNNERS.find((candidate) => candidate.recognises(lines));
  if (runner === undefined) {
    return lines.slice(-SUMMARY_TAIL_LINES).join('\n');
  }
  const failures = lines.filter(runner.failure).slice(0, MAX_FAILURE_LINES);
  const score = lines.filter(runner.score);
  return [...failures, ...score].map((line) => line.trim()).join('\n');
}
