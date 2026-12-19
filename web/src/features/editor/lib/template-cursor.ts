/**
 * Where what is typed inside `{{ … }}` starts on [line] at [column] — the column after the braces and
 * the spaces —, or `null` outside a template.
 */
export function templateStart(line: string, column: number): number | null {
  const before = line.slice(0, column - 1);
  const open = before.lastIndexOf('{{');
  if (open === -1 || before.lastIndexOf('}}') > open) {
    return null;
  }
  const typed = before.slice(open + 2);
  return open + 3 + (typed.length - typed.trimStart().length);
}
