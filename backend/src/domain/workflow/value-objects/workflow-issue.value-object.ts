/** Where in the text a problem is: the keys and indexes from the top (`['steps', 'review', 'prompt']`). */
export type IssuePath = readonly (string | number)[];

/**
 * One problem the validation of a workflow found (plan 32, B-06, B-09): where, and what — as a key
 * the client translates and its parameters. Never a sentence.
 */
export interface WorkflowIssue {
  readonly path: IssuePath;
  readonly messageKey: string;
  readonly params: Readonly<Record<string, unknown>>;
}

/** The issues of one check, split by weight: an error keeps a version from activating, a warning does not. */
export interface WorkflowFindings {
  readonly errors: readonly WorkflowIssue[];
  readonly warnings: readonly WorkflowIssue[];
}
