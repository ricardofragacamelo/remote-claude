import { DomainError } from '@domain/shared';

/** A model of the product this installation does not have (plan 34, S-169): `404`. */
export class WorkflowTemplateUnknownError extends DomainError {
  readonly code = 'WORKFLOW_TEMPLATE_UNKNOWN';
  readonly messageKey = 'workflow.error.templateUnknown';

  constructor(readonly template: string) {
    super(`no model ${template}`, { template });
  }
}
