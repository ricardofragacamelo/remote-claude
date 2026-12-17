import type { ReadModelsUseCase } from '@application/agent-settings';
import type { EngineRegistry } from '@application/session';
import type { BuilderModel, BuilderModels } from '@application/workflow';
import { UserId } from '@domain/auth';
import type { Logger } from '@shared/logging/logger';

/**
 * The models of an engine — the default one, unless named — for a folder, from its catalogue (plan 38, B-07) — what the
 * first turn of the assistant lists. An engine that does not answer leaves the list out: the
 * defaults apply, and the conversation still opens (S-29).
 */
export class AgentSettingsBuilderModels implements BuilderModels {
  constructor(
    private readonly models: ReadModelsUseCase,
    private readonly engines: EngineRegistry,
    private readonly logger: Logger,
  ) {}

  async list(
    userId: string,
    workspace: string,
    named: string | null = null,
  ): Promise<readonly BuilderModel[] | null> {
    const engine = named ?? this.engines.default.engine.value;
    try {
      const view = await this.models.execute(UserId.create(userId), engine, workspace);
      this.logger.debug(
        { op: 'workflow.builder.models', layer: 'adapter', count: view.models.length },
        'the workflow assistant read the models of the engine',
      );
      return view.models.map((model) => ({ value: model.value, displayName: model.displayName }));
    } catch (error) {
      this.logger.debug(
        { op: 'workflow.builder.models', layer: 'adapter', err: error },
        'the engine did not list its models: the assistant goes without them',
      );
      return null;
    }
  }
}
