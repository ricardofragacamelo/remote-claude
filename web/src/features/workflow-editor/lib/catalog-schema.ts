import type { TFunction } from 'i18next';
import type { WorkflowAction, WorkflowActionField } from '@remote-claude/contracts';

import { catalogText } from './catalog-text';

/** A node of a JSON Schema, as the completion of the editor reads it. */
export type SchemaNode = Readonly<Record<string, unknown>>;

/** The URI pattern the schema of a workflow applies to — the models of the editor of plan 36. */
export const WORKFLOW_MODEL_MATCH = '**/*.workflow.yaml';

/** The path a model of the editor is made at, so the schema reaches it and nothing else. */
export function workflowModelPath(workflowId: string): string {
  return `workflow-editor/${encodeURIComponent(workflowId)}.workflow.yaml`;
}

function fieldSchema(field: WorkflowActionField, t: TFunction): SchemaNode {
  const words = {
    title: catalogText(t, field.labelKey),
    description: catalogText(t, field.helpKey),
  };
  switch (field.type) {
    case 'enum':
      return { ...words, enum: [...field.options] };
    case 'number':
      return { ...words, type: 'integer', ...(field.max === null ? {} : { maximum: field.max }) };
    case 'boolean':
      return { ...words, type: 'boolean' };
    case 'list':
      return { ...words, type: 'array', ...(field.max === null ? {} : { maxItems: field.max }) };
    case 'steps':
      return { ...words, $ref: '#/definitions/steps' };
    default:
      return words;
  }
}

function actionSchema(action: WorkflowAction, t: TFunction): SchemaNode {
  const properties: Record<string, SchemaNode> = {
    action: {
      const: action.action,
      title: catalogText(t, action.labelKey),
      description: catalogText(t, action.helpKey),
    },
  };
  for (const field of action.fields) {
    properties[field.name] = fieldSchema(field, t);
  }
  return {
    type: 'object',
    properties,
    required: [
      'action',
      ...action.fields.filter((field) => field.required).map((field) => field.name),
    ],
  };
}

/**
 * The JSON Schema the editor's completion and hover read (plan 36, B-14; D-04): built from the
 * catalogue of actions, with the label and the help of each action and field in the person's
 * language. `action:` completes with the actions; once one is chosen, its required fields are
 * suggested. The markers never come from it — the backend's validation is the only one.
 */
export function catalogSchema(actions: readonly WorkflowAction[], t: TFunction): SchemaNode {
  const steps = {
    type: 'object',
    additionalProperties: {
      type: 'object',
      properties: {
        action: {
          enum: actions.map((action) => action.action),
          description: t('workflowEditor.text.actionHelp'),
        },
      },
      oneOf: actions.map((action) => actionSchema(action, t)),
    },
  };
  return {
    type: 'object',
    definitions: { steps },
    properties: { steps: { $ref: '#/definitions/steps' } },
  };
}
