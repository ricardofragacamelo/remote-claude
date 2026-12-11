import type {
  WorkflowDetailPayload,
  WorkflowRunStartedPayload,
  WorkflowTemplateListPayload,
} from '@remote-claude/contracts';

import { api } from '@/shared/api/api';
import type { TemplateFields } from '../types/workflow';

const enc = encodeURIComponent;

/** The models of the product, with the form of each (plan 34, B-28). */
export function fetchTemplates(): Promise<WorkflowTemplateListPayload> {
  return api.get('/workflow-templates');
}

/**
 * A run of a model. [key] names this one request: sent again — a double click, a retry after the
 * network fell — it answers the same run (S-173, S-179).
 */
export function startTemplate(
  id: string,
  fields: TemplateFields,
  key: string,
): Promise<WorkflowRunStartedPayload> {
  return api.post(`/workflow-templates/${enc(id)}/runs`, fields, {
    headers: { 'Idempotency-Key': key },
  });
}

/** The model as a workflow of the person's, in their words, to change before it runs (B-29). */
export function customizeTemplate(
  id: string,
  fields: Omit<TemplateFields, 'inputs'> & { readonly texts: Readonly<Record<string, string>> },
): Promise<WorkflowDetailPayload> {
  return api.post(`/workflow-templates/${enc(id)}/customize`, fields);
}
