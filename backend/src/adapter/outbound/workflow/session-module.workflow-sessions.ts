import type {
  CloseSessionUseCase,
  EngineRegistry,
  InterruptSessionUseCase,
  PromptSessionUseCase,
  SessionRegistry,
  StartSessionUseCase,
} from '@application/session';
import type { GrantSessionRuleUseCase } from '@application/permission';
import { WorkflowSessionGoneError, WorkflowSessionNoCapacityError } from '@application/workflow';
import type {
  OpenedWorkflowSession,
  PermissionProfile,
  WorkflowSessionOpening,
  WorkflowSessions,
} from '@application/workflow';
import { UserId } from '@domain/auth';
import { SessionId, SessionLimitReachedError, SessionNotFoundError } from '@domain/session';
import type { EffortLevel, PermissionMode, SessionApproval } from '@domain/session';
import type { Logger } from '@shared/logging/logger';

/**
 * What each profile of a step opens the session with (plan 32, B-27, D-08): its mode — `null` for
 * the session's own default — and who answers what no rule does.
 */
const PROFILES: Readonly<
  Record<PermissionProfile, { mode: PermissionMode | null; policy: SessionApproval['policy'] }>
> = {
  'ask-human': { mode: null, policy: 'human' },
  'rules-then-human': { mode: null, policy: 'human' },
  'rules-only': { mode: null, policy: 'rulesOnly' },
  'read-only': { mode: 'readOnly', policy: 'rulesOnly' },
  auto: { mode: null, policy: 'human' },
};

/** The approval a session of [opening] carries: its profile's, and the `auto` list — frozen now (S-243). */
export function approvalOf(opening: WorkflowSessionOpening): SessionApproval {
  return {
    policy: PROFILES[opening.permissions].policy,
    allow: opening.permissions === 'auto' ? opening.allow.map((item) => ({ ...item })) : [],
  };
}

/**
 * The sessions of a run, through the `session` module's own use cases (plan 32, B-26): opened with
 * the run as origin and the profile's policy, driven like a person's — prompts into the queue,
 * interrupts and closes — and checked for an owner like one.
 */
export class SessionModuleWorkflowSessions implements WorkflowSessions {
  constructor(
    private readonly starting: StartSessionUseCase,
    private readonly prompting: PromptSessionUseCase,
    private readonly interrupting: InterruptSessionUseCase,
    private readonly closing: CloseSessionUseCase,
    private readonly registry: SessionRegistry,
    private readonly engines: EngineRegistry,
    private readonly logger: Logger,
    // Plan 34, D-01: the session rule of a call approved while its session was parked.
    private readonly granting: GrantSessionRuleUseCase | null = null,
  ) {}

  async open(opening: WorkflowSessionOpening): Promise<OpenedWorkflowSession> {
    const fields = {
      op: 'workflow.session',
      layer: 'adapter',
      runId: opening.runId,
      engine: opening.engine,
      permissions: opening.permissions,
      allow: opening.allow.length,
      structured: opening.outputSchema !== null,
      resumed: opening.resume !== null,
    };
    this.logger.debug(fields, 'opening a session for a step of a run');
    try {
      const started = await this.starting.execute({
        workspacePath: opening.workspace,
        model: opening.model,
        permissionMode: PROFILES[opening.permissions].mode,
        engine: opening.engine,
        resumeFrom: this.resumeOf(opening),
        effort: opening.effort as EffortLevel | null,
        userId: UserId.create(opening.userId),
        // A run has no screen: it opens as the browser would — the list of live sessions says so.
        openedFrom: 'web',
        startedBy: {
          kind: 'workflow',
          runId: opening.runId,
          item: opening.item,
          depth: opening.depth,
        },
        outputSchema: opening.outputSchema,
        approval: approvalOf(opening),
      });
      const ref = started.conversation.ref;
      this.logger.debug(
        { ...fields, sessionId: started.session.id.value },
        'a session of a run opened',
      );
      return {
        sessionId: started.session.id.value,
        conversation: { engine: ref.engine.value, id: ref.id },
      };
    } catch (error) {
      this.logger.debug({ ...fields, err: error }, 'a session of a run did not open');
      if (error instanceof SessionLimitReachedError) {
        throw new WorkflowSessionNoCapacityError();
      }
      // A conversation to resume that is not there — deleted, or of another machine (S-159).
      if (opening.resume !== null && error instanceof SessionNotFoundError) {
        throw new WorkflowSessionGoneError();
      }
      throw error;
    }
  }

  async prompt(sessionId: string, userId: string, text: string): Promise<void> {
    this.logger.debug(
      { op: 'workflow.session', layer: 'adapter', sessionId, chars: text.length },
      'a step of a run prompts its session',
    );
    const send = await this.prompting.execute(sessionId, text, UserId.create(userId), 'web');
    send();
  }

  interrupt(sessionId: string, userId: string): Promise<void> {
    this.logger.debug(
      { op: 'workflow.session', layer: 'adapter', sessionId },
      'a run interrupts its session',
    );
    return this.interrupting.execute(sessionId, UserId.create(userId));
  }

  close(sessionId: string, userId: string): Promise<void> {
    this.logger.debug(
      { op: 'workflow.session', layer: 'adapter', sessionId },
      'a run closes its session',
    );
    return this.closing.execute(sessionId, UserId.create(userId));
  }

  canResume(engine: string | null): boolean {
    const port = this.engines.all.find((candidate) => candidate.engine.value === engine);
    return (port ?? this.engines.default).capabilities.resume;
  }

  allowAgain(sessionId: string, userId: string, pattern: string, requestId: string): void {
    this.logger.debug(
      { op: 'workflow.session.allowAgain', layer: 'adapter', sessionId, requestId },
      'a reopened session gets the rule of the call a person approved',
    );
    this.granting?.execute({
      sessionId: SessionId.create(sessionId),
      userId: UserId.create(userId),
      pattern,
      grantedFromRequestId: requestId,
    });
  }

  freeSlots(): number {
    return Math.max(0, this.registry.capacity - this.registry.size);
  }

  isLive(sessionId: string, userId: string): boolean {
    try {
      const live = this.registry.find(SessionId.create(sessionId));
      return live !== null && live.session.ownerId.value === userId;
    } catch (error) {
      // Not an id of ours: nothing live has it.
      this.logger.debug(
        { op: 'workflow.session', layer: 'adapter', sessionId, err: error },
        'a step named a session id that is not one',
      );
      return false;
    }
  }

  private resumeOf(
    opening: WorkflowSessionOpening,
  ): { readonly engine: string; readonly id: string } | null {
    const resume = opening.resume;
    if (resume === null) {
      return null;
    }
    return {
      engine: resume.engine ?? opening.engine ?? this.engines.default.engine.value,
      id: resume.id,
    };
  }
}
