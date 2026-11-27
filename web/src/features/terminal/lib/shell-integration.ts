/**
 * One mark of the shell integration (D-12), as the VS Code style `OSC 633` sequences say it — the
 * backend injects the scripts at spawn and never reads what they send; the screen does, here.
 */
export type ShellMark =
  | { readonly kind: 'promptStart' }
  | { readonly kind: 'commandStart' }
  | { readonly kind: 'executed' }
  | { readonly kind: 'finished'; readonly exitCode: number | null }
  | { readonly kind: 'commandLine'; readonly commandLine: string }
  | { readonly kind: 'cwd'; readonly cwd: string };

/** `\\` and `\xHH` — how the scripts escape `;`, a backslash and the control characters. */
export function unescapeValue(value: string): string {
  return value.replace(/\\(\\|x([0-9a-fA-F]{2}))/g, (_match, escaped: string, hex?: string) =>
    hex === undefined ? escaped : String.fromCharCode(Number.parseInt(hex, 16)),
  );
}

/** How each code of `OSC 633` reads its value. */
const PARSERS: Readonly<Record<string, (value: string, first: string) => ShellMark | null>> = {
  A: () => ({ kind: 'promptStart' }),
  B: () => ({ kind: 'commandStart' }),
  C: () => ({ kind: 'executed' }),
  D: (value) => {
    const exitCode = value === '' ? Number.NaN : Number.parseInt(value, 10);
    return { kind: 'finished', exitCode: Number.isNaN(exitCode) ? null : exitCode };
  },
  E: (_value, first) => ({ kind: 'commandLine', commandLine: unescapeValue(first) }),
  P: (value) =>
    value.startsWith('Cwd=')
      ? { kind: 'cwd', cwd: unescapeValue(value.slice('Cwd='.length)) }
      : null,
};

/**
 * What one `OSC 633` says, from the data after `633;` — or `null` for one this build does not
 * know, which is ignored rather than drawn.
 */
export function parseShellMark(data: string): ShellMark | null {
  const [code = '', ...rest] = data.split(';');
  const parse = Object.hasOwn(PARSERS, code) ? PARSERS[code] : undefined;

  return parse === undefined ? null : parse(rest.join(';'), rest[0] ?? '');
}
