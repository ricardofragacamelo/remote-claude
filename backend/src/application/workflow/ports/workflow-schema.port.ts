import type { WorkflowCatalogue, WorkflowIssue } from '@domain/workflow';

/**
 * The JSON Schema of `remote-claude/workflow@1` (plan 32, B-06, D-35): what the format knows, and
 * what a structure breaks of it — every problem at once, never the first only.
 */
export interface WorkflowSchema {
  catalogue(): WorkflowCatalogue;
  check(value: unknown): readonly WorkflowIssue[];
}
