import type {
  CommandGrant,
  CommandRequest,
  CommandResult,
  CommandRules,
  CommandVerdict,
  RuleGrant,
} from '@application/workflow';

/** Commands that end as the test says, by their text — and what they were asked. */
export class FakeCommands {
  readonly asked: CommandRequest[] = [];
  results = new Map<string, Omit<Partial<CommandResult>, 'output'> & { output?: string }>();

  /** Results given in order, before [results] — the first run, the second… (plan 34, F3). */
  readonly queue: (Omit<Partial<CommandResult>, 'output'> & { output?: string })[] = [];

  run(request: CommandRequest): Promise<CommandResult> {
    this.asked.push(request);
    const given = this.queue.shift() ?? this.results.get(request.command) ?? {};
    const output = new TextEncoder().encode(String(given.output ?? 'ok\n'));
    return Promise.resolve({
      exitCode: 0,
      durationMs: 5,
      output,
      size: output.byteLength,
      truncated: false,
      timedOut: false,
      aborted: false,
      ...given,
      ...(given.output === undefined ? {} : { output }),
    } as CommandResult);
  }
}

/** The rules of plan 15, as a test writes them: a verdict per command, and what was granted. */
export class FakeRules implements CommandRules {
  verdicts = new Map<string, CommandVerdict>();
  readonly granted: { commands: readonly string[]; folder: string; expiresAt: Date | null }[] = [];
  readonly revoked: string[] = [];

  evaluate(_userId: string, _engine: string, command: string): Promise<CommandVerdict> {
    return Promise.resolve(
      this.verdicts.get(command) ?? { outcome: 'allow', ruleId: 'rule-1', uncovered: [] },
    );
  }

  grant({ commands, folder, expiresAt }: CommandGrant): Promise<readonly string[]> {
    this.granted.push({ commands, folder, expiresAt });
    return Promise.resolve(commands.map((_, index) => `granted-${String(index)}`));
  }

  /** The rules granted from a refusal (plan 34, `grantRuleAndRetry`). */
  readonly rules: RuleGrant[] = [];

  grantRule(rule: RuleGrant): Promise<string> {
    this.rules.push(rule);
    return Promise.resolve(`rule-${String(this.rules.length)}`);
  }

  revoke(_userId: string, ruleIds: readonly string[]): Promise<void> {
    this.revoked.push(...ruleIds);
    return Promise.resolve();
  }
}
