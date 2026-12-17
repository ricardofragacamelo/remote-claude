import type { WorkflowIssue } from '@remote-claude/contracts';

/** The path of an issue inside its step — or inside the top, for `step` null — or `null` elsewhere. */
function relativePath(issue: WorkflowIssue, step: string | null): string | null {
  const parts = issue.path === '' ? [] : issue.path.split('.');
  let at = 0;
  let owner: string | null = null;
  while (parts[at] === 'steps' && parts[at + 1] !== undefined) {
    owner = parts[at + 1] as string;
    at += 2;
  }
  return owner === step ? parts.slice(at).join('.') : null;
}

/** What the validator says of the fields of one step, or of the top, by path. */
export interface FieldIssues {
  /** The problems whose place is exactly `path`. */
  at(path: string): readonly string[];
  /** The problems inside `path`, at any depth. */
  under(path: string): readonly { readonly path: string; readonly text: string }[];
}

/** The problems of a step (or of the top), each in the words of the screen. */
export function fieldIssues(
  errors: readonly WorkflowIssue[],
  step: string | null,
  words: (issue: WorkflowIssue) => string,
): FieldIssues {
  const placed = errors
    .map((issue) => ({ path: relativePath(issue, step), text: words(issue) }))
    .filter(
      (each): each is { path: string; text: string } => each.path !== null && each.path !== '',
    );
  return {
    at: (path) => placed.filter((each) => each.path === path).map((each) => each.text),
    under: (path) => placed.filter((each) => each.path.startsWith(`${path}.`)),
  };
}
