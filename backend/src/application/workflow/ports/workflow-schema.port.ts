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
  | 'items'
  | 'map'
  | 'union'
  | 'longText'
  | 'longTemplate'
  | 'model'
  | 'effort'
  | 'cron'
  | 'timezone'
  /** The address of a `webhook.call`: one under an entry of the allowlist the person may use (plan 37, D-26). */
  | 'webhook'
  /** The `to` of an `email.send`: the owner, `me`, or their verified address written out (plan 37, D-52). */
  | 'recipient';

/** One field of an action, as the schema says it. */
export interface FieldShape {
  readonly name: string;
  readonly type: FieldType;
  readonly required: boolean;
  readonly options: readonly string[];
  readonly max: number | null;
  /** The fields of an `object`, from the same schema — what the editor draws a group of controls of. */
  readonly children: readonly FieldShape[];
  /** What each element of a `list` is — one of a fixed set (an `enum`), an object, a line of text. */
  readonly item: FieldShape | null;
  /** What each value of a `map` is — the inputs of a run by name, for one. */
  readonly entry: FieldShape | null;
  /**
   * For a `union` — one of several objects, told apart by one field (`on`, for a trigger) —: that
   * field. Each child is then one variant, its `options` the values that choose it.
   */
  readonly discriminator: string | null;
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
