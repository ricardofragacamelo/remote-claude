import type {
  EvaluatePermissionUseCase,
  GrantPermissionRuleUseCase,
  RevokePermissionRulesUseCase,
} from '@application/permission';
import type { CommandGrant, CommandRules, CommandVerdict, RuleGrant } from '@application/workflow';
import { UserId } from '@domain/auth';
import { commandsOf } from '@domain/permission';
import type { Logger } from '@shared/logging/logger';

/** What the rules say of one command, alone. */
type Outcome = CommandVerdict['outcome'];

/**
 * The rules of plan 15, as a run asks them about the command of a verification (plan 34, B-11): the
 * same question an agent's `shell` call asks — the engine of the run, the command as the subject, the
 * folder of the run — with no live session, so no mode answers it: only a rule a person granted lets
 * it run (S-55), and `deny` wins (S-54). A compound line runs only when each of its parts may (S-53).
 */
export class PermissionModuleCommandRules implements CommandRules {
  constructor(
    private readonly evaluating: EvaluatePermissionUseCase,
    private readonly granting: GrantPermissionRuleUseCase,
    private readonly revoking: RevokePermissionRulesUseCase,
    private readonly logger: Logger,
    private readonly defaultEngine: () => string,
  ) {}

  async evaluate(
    userId: string,
    asked: string | null,
    command: string,
    folder: string,
  ): Promise<CommandVerdict> {
    const engine = asked ?? this.defaultEngine();
    const whole = await this.ask(userId, engine, command, folder);
    if (whole.outcome !== 'ask') {
      return { ...whole, uncovered: [] };
    }
    // Which parts no rule covers — what the decision names (S-53).
    const parts = commandsOf(command) ?? [command];
    const uncovered: string[] = [];
    for (const part of parts.length > 1 ? parts : []) {
      if ((await this.ask(userId, engine, part, folder)).outcome !== 'allow') {
        uncovered.push(part);
      }
    }
    this.logger.debug(
      {
        op: 'workflow.verify.rules',
        layer: 'adapter',
        folder,
        outcome: 'ask',
        parts: parts.length,
      },
      'no rule lets the command of a verification run',
    );
    return { outcome: 'ask', ruleId: null, uncovered };
  }

  async grant({ userId, commands, folder, expiresAt }: CommandGrant): Promise<readonly string[]> {
    const rules = await this.granting.executeAll(
      commands.map((command) => ({
        userId: UserId.create(userId),
        pattern: `shell(${command})`,
        decision: 'allow' as const,
        scope: 'project' as const,
        projectPath: { raw: folder },
        expiresAt,
        // The person approved it in the decision of the run (D-42); the run is in the trail.
        grantedVia: 'approval' as const,
      })),
    );
    return rules.map((rule) => rule.id);
  }

  async grantRule({ userId, pattern, scope, folder }: RuleGrant): Promise<string> {
    const rule = await this.granting.execute({
      userId: UserId.create(userId),
      pattern,
      decision: 'allow',
      scope,
      projectPath: scope === 'project' && folder !== null ? { raw: folder } : null,
      expiresAt: null,
      acknowledgeBroad: true,
      grantedVia: 'approval',
    });
    return rule.id;
  }

  async revoke(userId: string, ruleIds: readonly string[]): Promise<void> {
    if (ruleIds.length > 0) {
      await this.revoking.execute(UserId.create(userId), ruleIds);
    }
  }

  private async ask(
    userId: string,
    engine: string,
    command: string,
    folder: string,
  ): Promise<{ outcome: Outcome; ruleId: string | null }> {
    const evaluation = await this.evaluating.execute({
      userId: UserId.create(userId),
      engine,
      kind: 'shell',
      subject: { command },
      folder,
      mode: 'ask',
    });
    const rule = evaluation.answeringRule;
    // Only a rule answers: an `allow` of the mode is no allow here (S-55).
    const outcome: Outcome = rule === null ? 'ask' : evaluation.outcome;
    return { outcome, ruleId: rule === null ? null : rule.id };
  }
}
