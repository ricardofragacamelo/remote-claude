import type { CanonicalTool } from '@domain/engine';
import type { SessionAllowItem } from '@domain/session';
import { locatePath, normalizePath } from './rule-path';
import { commandsOf } from './shell-syntax';

const REGEX_SYNTAX = /[.+?^${}()|[\]\\]/g;

/** A command glob: `*` is anything, a space and a slash included; the rest is literal. */
function commandGlobCovers(glob: string, command: string): boolean {
  const source = glob
    .split('*')
    .map((part) => part.replace(REGEX_SYNTAX, '\\$&'))
    .join('.*');
  return new RegExp(`^${source}$`, 's').test(command.trim());
}

/**
 * Every command of the line matches (S-240): a compound line — `a && b`, `a; b`, a pipe — passes
 * only when each part does, the same split the rules of plan 15 make; a line with a substitution or
 * a redirection is never matched.
 */
function commandCovered(glob: string, line: string): boolean {
  const commands = commandsOf(line);
  return commands !== null && commands.every((command) => commandGlobCovers(glob, command));
}

/** The path, normalised, is inside the workspace and under [under] (S-242): no `..`, nowhere else. */
function pathCovered(under: string, path: string, folder: string | null): boolean {
  const scope = normalizePath(under);
  const relative = locatePath(path, folder).relative;
  if (scope === null || scope === '' || scope.startsWith('/') || relative === null) {
    return false;
  }
  return relative === scope || relative.startsWith(`${scope}/`);
}

function itemCovers(
  item: SessionAllowItem,
  tool: Pick<CanonicalTool, 'kind' | 'subject'>,
  folder: string | null,
): boolean {
  if (item.kind !== tool.kind) {
    return false;
  }
  if (item.command !== null) {
    return tool.subject.command !== undefined && commandCovered(item.command, tool.subject.command);
  }
  const paths = tool.subject.paths ?? [];
  return (
    item.under !== null &&
    paths.length > 0 &&
    paths.every((path) => pathCovered(item.under as string, path, folder))
  );
}

/**
 * The item of a session's list that approves [tool] in advance (plan 32, B-27, D-23), or `null`:
 * by its canonical kind, and its scope — the paths under a folder of the workspace, or every command
 * of the line matching a glob. A kind without a scope approves nothing.
 */
export function sessionAllowFor(
  items: readonly SessionAllowItem[],
  tool: Pick<CanonicalTool, 'kind' | 'subject'>,
  folder: string | null,
): SessionAllowItem | null {
  return items.find((item) => itemCovers(item, tool, folder)) ?? null;
}
