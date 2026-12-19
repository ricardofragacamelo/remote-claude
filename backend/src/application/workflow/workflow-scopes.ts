import { dataScope, WorkflowScopeUnknownStepError } from '@domain/workflow';
import type { ScopeItem } from '@domain/workflow';
import type { WorkflowValidator } from './validate-workflow';

/** What a step may read, and whether it came from the sketch of a text that fails the schema. */
export interface WorkflowScopeAnswer {
  readonly step: string | null;
  readonly items: readonly ScopeItem[];
  readonly sketch: boolean;
}

/**
 * The data scope of a step (plan 42, B-04, D-03): the text on the editor read as a workflow — by its
 * sketch when it fails the schema (S-27) — and what [step] may read in it. Nothing is saved.
 *
 * @throws {WorkflowYamlInvalidError} the text does not read as a workflow at all (S-29)
 * @throws {WorkflowScopeUnknownStepError} the text has no such step (S-28)
 */
export class WorkflowScopes {
  constructor(private readonly validator: WorkflowValidator) {}

  of(text: string, step: string | null): WorkflowScopeAnswer {
    const read = this.validator.readOrRefuse(text);
    const items = dataScope(read.definition, step);
    if (items === undefined) {
      // `null` is every step's outside: only a name the text lacks has no scope.
      throw new WorkflowScopeUnknownStepError(String(step));
    }
    return { step, items, sketch: read.sketch === true };
  }
}
