/** Past this many cells, the difference is said whole instead of line by line — the text is too big to compare. */
const MAX_CELLS = 4_000_000;

/**
 * The difference between two texts, line by line (plan 32, D-03): `-` a line only in [before], `+`
 * one only in [after], two spaces one in both — what a `412` shows of the version saved meanwhile.
 * The longest common subsequence; above {@link MAX_CELLS} every line of one, then every line of the
 * other.
 */
export function lineDiff(before: string, after: string): string {
  const left = before.split('\n');
  const right = after.split('\n');

  if (left.length * right.length > MAX_CELLS) {
    return [...left.map((line) => `- ${line}`), ...right.map((line) => `+ ${line}`)].join('\n');
  }
  return walk(left, right, commonLengths(left, right)).join('\n');
}

/** The length of the longest common subsequence of every pair of suffixes, row by row. */
function commonLengths(
  left: readonly string[],
  right: readonly string[],
): (i: number, j: number) => number {
  const width = right.length + 1;
  const lengths = new Uint32Array((left.length + 1) * width);
  const at = (i: number, j: number): number => lengths[i * width + j] as number;
  for (let i = left.length - 1; i >= 0; i -= 1) {
    for (let j = right.length - 1; j >= 0; j -= 1) {
      lengths[i * width + j] =
        left[i] === right[j] ? at(i + 1, j + 1) + 1 : Math.max(at(i + 1, j), at(i, j + 1));
    }
  }
  return at;
}

function walk(
  left: readonly string[],
  right: readonly string[],
  at: (i: number, j: number) => number,
): string[] {
  const lines: string[] = [];
  let i = 0;
  let j = 0;
  while (i < left.length || j < right.length) {
    if (i < left.length && j < right.length && left[i] === right[j]) {
      lines.push(`  ${left[i] as string}`);
      i += 1;
      j += 1;
    } else if (j < right.length && (i === left.length || at(i, j + 1) >= at(i + 1, j))) {
      lines.push(`+ ${right[j] as string}`);
      j += 1;
    } else {
      lines.push(`- ${left[i] as string}`);
      i += 1;
    }
  }
  return lines;
}
