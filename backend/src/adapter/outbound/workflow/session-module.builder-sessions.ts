import type {
  CloseSessionUseCase,
  EngineRegistry,
  InterruptSessionUseCase,
  PromptSessionUseCase,
  StartSessionUseCase,
} from '@application/session';
import type {
  BuilderSessionOpening,
  BuilderSessions,
  OpenedBuilderSession,
} from '@application/workflow';
import { UserId } from '@domain/auth';
import { EngineCapabilityUnavailableError, requireCapability } from '@domain/engine';
import type { EffortLevel } from '@domain/session';
import type { Logger } from '@shared/logging/logger';
import { SessionDriver } from './session-driver';

/**
 * The sessions of the workflow assistant, through the `session` module's own use cases (plan 38,
 * B-06): the engine chosen — the default one, else —, read-only with the policy that asks nobody, the origin `builder`, the
 * folder as its working directory and the schema of the answer. An engine without `structuredOutput`
 * or `readOnly` is refused before anything is spawned (D-14).
 */
export class SessionModuleBuilderSessions extends SessionDriver implements BuilderSessions {
  constructor(
    private readonly starting: StartSessionUseCase,
    prompting: PromptSessionUseCase,
    interrupting: InterruptSessionUseCase,
    closing: CloseSessionUseCase,
    private readonly engines: EngineRegistry,
    logger: Logger,
  ) {
    super(prompting, interrupting, closing, logger, {
      op: 'workflow.builder.session',
      prompt: 'the workflow assistant prompts its session',
      interrupt: 'the workflow assistant interrupts its session',
      close: 'the workflow assistant closes its session',
    });
  }

  async open(opening: BuilderSessionOpening): Promise<OpenedBuilderSession> {
    const fields = {
      op: 'workflow.builder.session',
      layer: 'adapter',
      workflowId: opening.workflowId,
      engine: opening.engine,
      model: opening.model,
      effort: opening.effort,
    };
    this.logger.debug(fields, 'opening a session for the workflow assistant');
    this.refuseWhatTheEngineLacks(opening.engine);
    try {
      const started = await this.starting.execute({
        workspacePath: opening.workspace,
        model: opening.model,
        permissionMode: 'readOnly',
        engine: opening.engine,
        resumeFrom: null,
        effort: opening.effort as EffortLevel | null,
        userId: UserId.create(opening.userId),
        openedFrom: 'web',
        startedBy: { kind: 'builder', workflowId: opening.workflowId },
        outputSchema: opening.outputSchema,
        approval: { policy: 'rulesOnly', allow: [] },
      });
      const sessionId = started.session.id.value;
      this.logger.debug({ ...fields, sessionId }, 'the session of the workflow assistant opened');
      return { sessionId };
    } catch (error) {
      this.logger.debug(
        { ...fields, err: error },
        'the session of the workflow assistant did not open',
      );
      throw error;
    }
  }

  /** The engine chosen — the default one, else — must answer in a schema and run read-only (D-14, S-19). */
  private refuseWhatTheEngineLacks(named: string | null): void {
    const engine = named === null ? this.engines.default : this.engines.require(named);
    const name = engine.engine.value;
    requireCapability(name, engine.capabilities, 'structuredOutput');
    if (!engine.capabilities.permissionModes.includes('readOnly')) {
      throw new EngineCapabilityUnavailableError(name, 'readOnly');
    }
  }
}
