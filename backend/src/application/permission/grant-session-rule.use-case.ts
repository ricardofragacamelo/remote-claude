import type { UserId } from '@domain/auth';
import type { IdGenerator } from '@domain/shared';
import type { Clock } from '@domain/shared';
import { PermissionRule } from '@domain/permission';
import type { SessionId } from '@domain/session';
import type { PermissionRegistry } from './permission-registry';
import type { PermissionSettings } from './permission-settings';

/** The rule a person granted for one session, without a card in it (plan 34, D-01). */
export interface GrantSessionRuleCommand {
  readonly sessionId: SessionId;
  /** Who answered — the rule is theirs. */
  readonly userId: UserId;
  readonly pattern: string;
  /** The request the answer was to, in the session parked before this one. */
  readonly grantedFromRequestId: string;
}

/**
 * A `session` rule granted after the fact (plan 34, B-24, D-01): a run's session parked while a
 * person was asked about a tool; the answer reopens its conversation, and the agent asks again for
 * the very same call — this rule lets it, and the same calls after it in the batch, run without
 * asking twice. It lives in memory, like every `session` rule, and dies with the session.
 */
export class GrantSessionRuleUseCase {
  constructor(
    private readonly registry: PermissionRegistry,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly settings: PermissionSettings,
  ) {}

  execute(command: GrantSessionRuleCommand): void {
    const now = this.clock.now();
    this.registry.addRule(
      PermissionRule.create(
        {
          id: this.ids.next(),
          userId: command.userId,
          sessionId: command.sessionId,
          projectPath: null,
          pattern: command.pattern,
          decision: 'allow',
          scope: 'session',
          createdAt: now,
          expiresAt: new Date(now.getTime() + this.settings.ruleLifetimeMs),
          grantedVia: 'approval',
          grantedFromRequestId: command.grantedFromRequestId,
        },
        this.settings.ruleLifetimeMs,
      ),
    );
  }
}
