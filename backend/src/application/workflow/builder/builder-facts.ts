import { AUTONOMY_PROFILES } from '@domain/workflow';
import type { WorkflowActionCatalogue } from '../action-catalog';
import { WORKFLOW_TEMPLATES } from '../templates/templates';
import type { BuilderFacts, ContextAction } from './builder-context';
import type { BuilderModels } from './ports/builder-sessions.port';

/** The JSON Schema of `workflow@1`, as a value — what the first turn carries whole (D-10). */
export interface WorkflowSchemaSource {
  source(): Readonly<Record<string, unknown>>;
}

/** What a request of the context is about: whose, which folder, which language. */
export interface FactsRequest {
  readonly userId: string;
  readonly workspace: string;
  /** The agent of the conversation — its models are the ones listed; `null`, the default's. */
  readonly engine?: string | null;
  readonly locale: BuilderFacts['locale'];
}

/**
 * Gathers what the first turn of a conversation carries (plan 38, B-07; D-03): the schema, the
 * actions of this installation, the models of the product rendered for the folder, the engine's
 * models and the autonomy profiles. The engine that does not list its models leaves them out (S-29).
 */
export class BuilderFactsReader {
  constructor(
    private readonly schema: WorkflowSchemaSource,
    private readonly catalogue: WorkflowActionCatalogue,
    private readonly models: BuilderModels,
  ) {}

  async read(request: FactsRequest): Promise<BuilderFacts> {
    return {
      locale: request.locale,
      workspace: request.workspace,
      schema: this.schema.source(),
      actions: this.actions(),
      templates: templatesFor(request.workspace),
      models: await this.models.list(request.userId, request.workspace, request.engine ?? null),
      profiles: [...AUTONOMY_PROFILES],
    };
  }

  private actions(): readonly ContextAction[] {
    return this.catalogue.list().map((action) => ({
      action: action.action,
      available: action.available,
      capability: action.capability,
      fields: action.fields.map((field) => ({
        name: field.name,
        type: field.type,
        required: field.required,
        options: field.options,
      })),
    }));
  }
}

/** The models of the product, rendered with the defaults of their form for [workspace] (S-24). */
export function templatesFor(
  workspace: string,
): readonly { readonly id: string; readonly text: string }[] {
  const params = {
    workspace,
    autonomy: 'balanced',
    budgetUsd: null,
    timeout: '12h',
    engine: null,
    model: null,
    effort: null,
    commit: 'never',
  } as const;
  return [...WORKFLOW_TEMPLATES.values()].map((template) => ({
    id: template.id,
    text: template.text(params),
  }));
}
