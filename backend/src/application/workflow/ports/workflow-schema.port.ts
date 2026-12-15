import type { WorkflowCatalogue, WorkflowIssue } from '@domain/workflow';

/** The control a field of an action is drawn with in the editor's form (plan 36, B-07). */
export type FieldType =
  | 'text'
  | 'template'
  | 'number'
  | 'boolean'
  | 'duration'
  | 'enum'
  | 'list'
  | 'path'
  | 'permissions'
  | 'output'
  | 'object'
  | 'steps'
  | 'condition'
  | 'next'
  | 'fallback'
  | 'engine'
  | 'items';

/** One field of an action, as the schema says it. */
export interface FieldShape {
  readonly name: string;
  readonly type: FieldType;
  readonly required: boolean;
  readonly options: readonly string[];
  readonly max: number | null;
}

/** One action of the format, as the schema says it: its fields, the plan that brings it, whether it holds steps. */
export interface ActionShape {
  readonly action: string;
  readonly plan: number | null;
  readonly container: boolean;
  readonly fields: readonly FieldShape[];
}

/**
 * The JSON Schema of `remote-claude/workflow@1` (plan 32, B-06, D-35): what the format knows, and
 * what a structure breaks of it — every problem at once, never the first only.
 */
export interface WorkflowSchema {
  catalogue(): WorkflowCatalogue;
  check(value: unknown): readonly WorkflowIssue[];
  /** Every action of the format, with its fields — what the editor's catalogue is drawn from (plan 36, B-07). */
  actions(): readonly ActionShape[];
  /** The fields of the top of a text — what the mode Configuration draws (plan 40, B-14). */
  topFields(): readonly FieldShape[];
}
