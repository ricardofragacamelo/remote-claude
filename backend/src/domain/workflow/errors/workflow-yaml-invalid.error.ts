import { DomainError } from '@domain/shared';

/**
 * A text that does not even read as YAML, where a route needs it read (plan 42, B-04, S-29): `422`,
 * with where the reading broke when the reader says.
 */
export class WorkflowYamlInvalidError extends DomainError {
  readonly code = 'WORKFLOW_YAML_INVALID';
  readonly messageKey = 'workflow.error.yamlInvalid';

  constructor(
    readonly line: number | null,
    readonly column: number | null,
  ) {
    super('workflow text is not YAML', line === null ? {} : { line, column });
  }
}
