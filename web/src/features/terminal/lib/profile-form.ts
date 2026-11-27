import type { AppErrorDetail } from '@/shared/api/errors';
import type { ProfilesInput, ShellProfile } from '../types/terminal';

/** One custom profile as the form holds it — the arguments as one line, split on spaces. */
export interface ProfileRow {
  readonly name: string;
  readonly path: string;
  readonly args: string;
}

/** What is wrong with each field, by the field's name as the server spells it — `custom[0].path`. */
export type FieldErrors = Readonly<Record<string, string>>;

/** The field of a custom profile, as the server names it. */
export function fieldOf(index: number, field: 'name' | 'path' | 'args'): string {
  return `custom[${String(index)}].${field}`;
}

/** The arguments of a line — on spaces; an empty line has none. */
export function argsOf(line: string): string[] {
  return line.split(/\s+/).filter((arg) => arg !== '');
}

/** The rows of the custom profiles the server keeps. */
export function rowsOf(profiles: readonly ShellProfile[]): ProfileRow[] {
  return profiles
    .filter((profile) => profile.source === 'custom')
    .map((profile) => ({ name: profile.name, path: profile.path, args: profile.args.join(' ') }));
}

/**
 * What the browser can tell before asking (plan 12, B-21): a name that is missing or taken, a path
 * that is not absolute, a default that names no profile. Whether the path exists and runs is the
 * server's to say — it answers in `details[]`.
 */
export function localErrors(
  rows: readonly ProfileRow[],
  builtIn: readonly string[],
  defaultProfile: string | null,
): FieldErrors {
  const errors: Record<string, string> = {};
  const used = new Set(builtIn);

  rows.forEach((row, index) => {
    const name = row.name.trim();

    if (name === '') errors[fieldOf(index, 'name')] = 'required';
    else if (used.has(name)) errors[fieldOf(index, 'name')] = 'duplicate';

    if (row.path.trim() === '') errors[fieldOf(index, 'path')] = 'required';
    else if (!row.path.startsWith('/')) errors[fieldOf(index, 'path')] = 'notAbsolute';

    used.add(name);
  });

  if (defaultProfile !== null && !used.has(defaultProfile)) {
    errors['defaultProfile'] = 'unknown';
  }

  return errors;
}

/** What the server refused, by field — an argument's own error is its profile's arguments'. */
export function serverErrors(details: readonly AppErrorDetail[]): FieldErrors {
  return Object.fromEntries(
    details.map((detail) => [detail.field.replace(/(\.args)\[\d+\]$/, '$1'), detail.rule]),
  );
}

/** The body of `PUT /terminals/profiles`. */
export function inputOf(
  rows: readonly ProfileRow[],
  defaultProfile: string | null,
  shellIntegration: boolean,
): ProfilesInput {
  return {
    custom: rows.map((row) => ({
      name: row.name.trim(),
      path: row.path.trim(),
      args: argsOf(row.args),
    })),
    defaultProfile,
    shellIntegration,
  };
}
