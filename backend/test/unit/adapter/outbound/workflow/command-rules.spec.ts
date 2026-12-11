import { describe, expect, it } from 'vitest';

import type {
  EvaluatePermissionCommand,
  EvaluatePermissionUseCase,
  GrantPermissionRuleUseCase,
  PermissionEvaluation,
  RevokePermissionRulesUseCase,
} from '@application/permission';
import type { GrantPermissionRuleCommand } from '@application/permission';
import { PermissionModuleCommandRules } from '@adapter/outbound/workflow/permission-module.command-rules';
import { WorkflowVerificationListener } from '@adapter/outbound/workflow/workflow-verification.listener';
import type { VerificationRelease } from '@application/workflow';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/** What the rules answer each command with, and the rule that answered. */
function rules(answers: Record<string, ['allow' | 'deny' | 'ask', string | null]>) {
  const asked: EvaluatePermissionCommand[] = [];
  const granted: GrantPermissionRuleCommand[][] = [];
  const revoked: string[][] = [];
  const evaluate = {
    execute: (command: EvaluatePermissionCommand) => {
      asked.push(command);
      const [outcome, ruleId] = answers[String(command.subject.command)] ?? ['ask', null];
      return Promise.resolve({
        outcome,
        answeringRule: ruleId === null ? null : { id: ruleId },
        matching: [],
        reasons: [],
        caveats: [],
      } as unknown as PermissionEvaluation);
    },
  } as unknown as EvaluatePermissionUseCase;
  const single: GrantPermissionRuleCommand[] = [];
  const grant = {
    execute: (command: GrantPermissionRuleCommand) => {
      single.push(command);
      return Promise.resolve({ id: `one-${String(single.length)}` });
    },
    executeAll: (commands: GrantPermissionRuleCommand[]) => {
      granted.push(commands);
      return Promise.resolve(commands.map((_, index) => ({ id: `r${String(index)}` })));
    },
  } as unknown as GrantPermissionRuleUseCase;
  const revoke = {
    execute: (_userId: unknown, ids: string[]) => {
      revoked.push(ids);
      return Promise.resolve([]);
    },
  } as unknown as RevokePermissionRulesUseCase;
  const adapter = new PermissionModuleCommandRules(
    evaluate,
    grant,
    revoke,
    new RecordingLogger().logger,
    () => 'default-engine',
  );
  return { adapter, asked, granted, revoked, single };
}

const OWNER = 'auth|owner';

describe('the rules a verification asks — plan 34, B-11', () => {
  it('asks as a shell call of the engine, in the folder, with no session to answer by its mode — S-55', async () => {
    const { adapter, asked } = rules({ 'npm test': ['allow', 'rule-7'] });

    expect(await adapter.evaluate(OWNER, 'claude', 'npm test', '/w')).toEqual({
      outcome: 'allow',
      ruleId: 'rule-7',
      uncovered: [],
    });
    expect(asked[0]).toMatchObject({
      engine: 'claude',
      kind: 'shell',
      subject: { command: 'npm test' },
      folder: '/w',
      mode: 'ask',
    });
  });

  it('asks with the engine of the installation when the workflow names none', async () => {
    const { adapter, asked } = rules({ 'npm test': ['allow', 'r'] });
    await adapter.evaluate(OWNER, null, 'npm test', '/w');

    expect(asked[0]?.engine).toBe('default-engine');
  });

  it('an allow no rule gave is no allow — S-55', async () => {
    const { adapter } = rules({ 'npm test': ['allow', null] });

    expect((await adapter.evaluate(OWNER, 'claude', 'npm test', '/w')).outcome).toBe('ask');
  });

  it('a deny wins and asks nothing more — S-54', async () => {
    const { adapter, asked } = rules({ 'npm test': ['deny', 'deny-1'] });

    expect(await adapter.evaluate(OWNER, 'claude', 'npm test', '/w')).toEqual({
      outcome: 'deny',
      ruleId: 'deny-1',
      uncovered: [],
    });
    expect(asked).toHaveLength(1);
  });

  it('names the parts of a compound line no rule covers — S-53', async () => {
    const { adapter } = rules({ 'npm test': ['allow', 'r1'] });

    expect(await adapter.evaluate(OWNER, 'claude', 'npm test && rm -rf build', '/w')).toEqual({
      outcome: 'ask',
      ruleId: null,
      uncovered: ['rm -rf build'],
    });
    expect((await adapter.evaluate(OWNER, 'claude', 'make', '/w')).uncovered).toEqual([]);
  });

  it('grants each command in the folder, approved by a person, and takes them back', async () => {
    const { adapter, granted, revoked } = rules({});
    const until = new Date('2026-12-11T00:00:00.000Z');

    expect(
      await adapter.grant({
        userId: OWNER,
        commands: ['npm test', 'npm run lint'],
        folder: '/w',
        expiresAt: until,
      }),
    ).toEqual(['r0', 'r1']);
    expect(granted[0]?.[0]).toMatchObject({
      pattern: 'shell(npm test)',
      decision: 'allow',
      scope: 'project',
      projectPath: { raw: '/w' },
      expiresAt: until,
      grantedVia: 'approval',
    });
    await adapter.revoke(OWNER, []);
    await adapter.revoke(OWNER, ['r0']);
    expect(revoked).toEqual([['r0']]);
  });
});

describe('the end of a run, for its verifications — plan 34, B-10, B-11', () => {
  it('releases what the run held, and says a failure without throwing', async () => {
    const log = new RecordingLogger();
    const released: string[] = [];
    const ok = new WorkflowVerificationListener(
      {
        ended: (runId: string) => Promise.resolve(released.push(runId)),
      } as unknown as VerificationRelease,
      log.logger,
    );
    await ok.onRunFinished({ runId: 'r1', parentRunId: null, status: 'succeeded' } as never);
    expect(released).toEqual(['r1']);

    const failing = new WorkflowVerificationListener(
      { ended: () => Promise.reject(new Error('db')) } as unknown as VerificationRelease,
      log.logger,
    );
    await failing.onRunFinished({ runId: 'r2', parentRunId: null, status: 'failed' } as never);
    expect(log.withOp('workflow.verify.release').map((line) => line.level)).toEqual([
      'debug',
      'warn',
    ]);
  });
});

describe('the rule a person grants from a refusal — plan 34, S-87', () => {
  it('grants it as approved, in the folder of the refusal or everywhere', async () => {
    const { adapter, single } = rules({});

    expect(
      await adapter.grantRule({
        userId: OWNER,
        pattern: 'shell(make)',
        scope: 'project',
        folder: '/w',
      }),
    ).toBe('one-1');
    await adapter.grantRule({
      userId: OWNER,
      pattern: 'shell(make)',
      scope: 'always',
      folder: '/w',
    });
    await adapter.grantRule({
      userId: OWNER,
      pattern: 'shell(make)',
      scope: 'project',
      folder: null,
    });

    expect(single.map((rule) => [rule.scope, rule.projectPath, rule.grantedVia])).toEqual([
      ['project', { raw: '/w' }, 'approval'],
      ['always', null, 'approval'],
      ['project', null, 'approval'],
    ]);
  });

  it('a command the shell hides from the rules is one part, never split', async () => {
    const { adapter, asked } = rules({});

    expect(await adapter.evaluate(OWNER, null, 'echo $(date)', '/w')).toEqual({
      outcome: 'ask',
      ruleId: null,
      uncovered: [],
    });
    expect(asked).toHaveLength(1);
  });
});
