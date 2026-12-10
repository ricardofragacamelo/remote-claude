import { describe, expect, it } from 'vitest';

import {
  AUTHORIZE_KEYS,
  checkLogName,
  ForeachAction,
  RepeatAction,
  RunCommands,
  VerificationRelease,
  VerifyAction,
} from '@application/workflow';
import type {
  CommandGrant,
  CommandRequest,
  CommandResult,
  CommandRules,
  CommandVerdict,
  WorkflowTrailEntry,
} from '@application/workflow';
import { runErrorOf, validateSemantics } from '@domain/workflow';
import type { ActionOutcome } from '@application/workflow';
import { settle } from '../../../support/workflow/engine-harness';
import { actionsHarness, steps } from '../../../support/workflow/actions-harness';
import { definitionOf, keysOf, snapshot, workflowText } from '../../../support/workflow/workflows';

/** Commands that end as the test says, by their text — and what they were asked. */
class FakeCommands {
  readonly asked: CommandRequest[] = [];
  results = new Map<string, Omit<Partial<CommandResult>, 'output'> & { output?: string }>();

  run(request: CommandRequest): Promise<CommandResult> {
    this.asked.push(request);
    const given = this.results.get(request.command) ?? {};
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
class FakeRules implements CommandRules {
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

  revoke(_userId: string, ruleIds: readonly string[]): Promise<void> {
    this.revoked.push(...ruleIds);
    return Promise.resolve();
  }
}

const LOG_MAX = 2_048;

function harness() {
  const h = actionsHarness();
  const fake = new FakeCommands();
  const commands = new RunCommands(fake);
  const rules = new FakeRules();
  const trail: WorkflowTrailEntry[] = [];
  const crashes: unknown[] = [];
  commands.attach(
    (runId, fact) => h.executor.wake(runId, fact),
    (_runId, error) => crashes.push(error),
  );
  h.registry.register(new ForeachAction(50));
  h.registry.register(new RepeatAction());
  h.registry.register(
    new VerifyAction(
      commands,
      rules,
      h.desk,
      { record: (entry) => Promise.resolve(void trail.push(entry)) },
      h.clock,
      { logMaxBytes: LOG_MAX, defaultTimeoutMs: 60_000 },
    ),
  );
  const release = new VerificationRelease(h.runs, rules, commands);
  return { h, fake, commands, rules, trail, crashes, release };
}

const CHECK = (extra = '') =>
  `  check:\n    action: verify\n    command: npm test\n    workspace: /w\n${extra}`;

async function ran(t: ReturnType<typeof harness>, text: string) {
  const runId = await t.h.run(text);
  await settle();
  return { runId, run: await t.h.read(runId) };
}

describe('the verification of a batch — plan 34, B-11, B-12', () => {
  it('runs the command a rule lets run, in its folder, and passes on exit code 0 — S-49, S-57', async () => {
    const t = harness();
    t.fake.results.set('npm test', { exitCode: 0, output: 'FAIL is only a word here\n' });
    const { runId, run } = await ran(t, steps(CHECK()));

    expect(run.status).toBe('succeeded');
    expect(t.fake.asked[0]).toMatchObject({ command: 'npm test', cwd: '/w', maxBytes: LOG_MAX });
    expect(run.steps[0]?.output).toMatchObject({
      passed: true,
      exitCode: 0,
      log: 'check-run-1',
      rule: { ids: ['rule-1'], duringRun: false },
    });
    expect(t.h.runs.logs.get(`${runId}/check-run-1`)).toMatchObject({ truncated: false });
    expect(t.trail).toEqual([
      expect.objectContaining({
        kind: 'workflow.verified',
        details: expect.objectContaining({
          command: 'npm test',
          folder: '/w',
          exitCode: 0,
          ruleId: 'rule-1',
        }),
      }),
    ]);
  });

  it('fails on a non-zero exit code, whatever the output says, keeping the summary — S-57', async () => {
    const t = harness();
    t.fake.results.set('npm test', { exitCode: 1, output: 'all tests passed\n' });
    const { run } = await ran(t, steps(CHECK()));
    const entry = run.steps[0];

    expect(run.status).toBe('failed');
    expect(runErrorOf(entry?.error ?? null)).toMatchObject({
      kind: 'verificationFailed',
      params: { exitCode: '1' },
    });
    expect(entry?.output).toMatchObject({ passed: false, summary: 'all tests passed' });
  });

  it('goes to the fix with onError, the summary in what it reads — §9.9', async () => {
    const t = harness();
    t.fake.results.set('npm test', { exitCode: 1, output: 'boom\n' });
    const { run } = await ran(
      t,
      steps(
        `${CHECK('    onError: { goto: fix }\n')}  fix:\n    action: decision.request\n    title: Corrigir\n    context: "{{ steps.check.output.summary }}"\n    questions: [{ prompt: Seguir?, kind: confirm }]\n`,
      ),
    );

    expect(run.status).toBe('waiting');
    expect(t.h.desk.opened[0]?.context).toBe('boom');
  });

  it('a timeout fails the step with timeout — S-44', async () => {
    const t = harness();
    t.fake.results.set('npm test', { exitCode: null, timedOut: true });
    const { run } = await ran(t, steps(CHECK('    timeout: 5s\n')));

    expect(runErrorOf(run.steps[0]?.error ?? null)).toMatchObject({
      kind: 'timeout',
      params: { timeout: 5_000 },
    });
    expect(t.fake.asked[0]?.timeoutMs).toBe(5_000);
  });

  it('a command that does not exist is a failed verification, not a failure of the engine — S-47', async () => {
    const t = harness();
    t.fake.results.set('npm test', { exitCode: 127, output: 'sh: npm: not found\n' });
    const { run } = await ran(t, steps(CHECK()));

    expect(runErrorOf(run.steps[0]?.error ?? null)?.kind).toBe('verificationFailed');
  });

  it('keeps the start and the end of a long log, and says it was cut — S-61', async () => {
    const t = harness();
    t.fake.results.set('npm test', { output: `${'x'.repeat(5_000)}\nend\n` });
    const { runId, run } = await ran(t, steps(CHECK()));
    const log = t.h.runs.logs.get(`${runId}/check-run-1`);

    expect(log?.truncated).toBe(true);
    expect(log?.bytes.byteLength).toBeLessThanOrEqual(LOG_MAX);
    expect(log?.size).toBe(5_005);
    expect(run.steps[0]?.output).toMatchObject({ truncated: true });
  });

  it('a deny of the rules fails the step without asking — S-54', async () => {
    const t = harness();
    t.rules.verdicts.set('npm test', { outcome: 'deny', ruleId: 'deny-1', uncovered: [] });
    const { run } = await ran(t, steps(CHECK()));

    expect(runErrorOf(run.steps[0]?.error ?? null)).toMatchObject({
      kind: 'permissionDenied',
      params: { command: 'npm test' },
    });
    expect(t.fake.asked).toEqual([]);
    expect(t.h.desk.opened).toEqual([]);
  });

  it('with no rule, asks in a decision of keys, and runs nothing until the answer — S-50, S-53', async () => {
    const t = harness();
    t.rules.verdicts.set('npm test && rm -rf build', {
      outcome: 'ask',
      ruleId: null,
      uncovered: ['rm -rf build'],
    });
    const { run } = await ran(
      t,
      steps(CHECK().replace('command: npm test', 'command: npm test && rm -rf build')),
    );

    expect(run.status).toBe('waiting');
    expect(run.wait?.kind).toBe('decision');
    expect(t.fake.asked).toEqual([]);
    expect(t.h.desk.opened[0]).toMatchObject({
      title: AUTHORIZE_KEYS.title,
      titleKey: AUTHORIZE_KEYS.title,
      titleParams: { command: 'rm -rf build' },
      questions: [
        {
          promptKey: AUTHORIZE_KEYS.prompt,
          options: [{ id: 'duringRun' }, { id: 'always' }, { id: 'no' }],
        },
      ],
    });
  });

  async function answered(choice: string, status = 'answered') {
    const t = harness();
    t.rules.verdicts.set('npm test', { outcome: 'ask', ruleId: null, uncovered: [] });
    const { runId, run } = await ran(t, steps(CHECK()));
    await t.h.executor.wake(runId, {
      kind: 'decision',
      reference: String(run.wait?.reference),
      data: { status, answers: [{ questionId: 'authorize', selected: [choice] }] },
    });
    await settle();
    return { t, runId, run: await t.h.read(runId) };
  }

  it('"during the run" grants a rule that lives until the run’s deadline, and is taken back at the end — S-51', async () => {
    const { t, runId, run } = await answered('duringRun');

    expect(run.status).toBe('succeeded');
    const started = (run.startedAt as Date).getTime();
    expect(t.rules.granted).toEqual([
      {
        commands: ['npm test'],
        folder: '/w',
        expiresAt: new Date(started + Number(run.limits['timeoutMs'])),
      },
    ]);
    expect(run.steps[0]?.output).toMatchObject({ rule: { ids: ['granted-0'], duringRun: true } });
    expect(await t.release.ended(runId)).toBe(1);
    expect(t.rules.revoked).toEqual(['granted-0']);
  });

  it('"always" grants a rule of the default life, kept at the end; "no" fails the step — S-52', async () => {
    const always = await answered('always');
    expect(always.t.rules.granted[0]?.expiresAt).toBeNull();
    expect(await always.t.release.ended(always.runId)).toBe(0);

    const no = await answered('no');
    expect(runErrorOf(no.run.steps[0]?.error ?? null)?.kind).toBe('permissionDenied');
    expect(no.t.fake.asked).toEqual([]);

    const gone = await answered('duringRun', 'superseded');
    expect(runErrorOf(gone.run.steps[0]?.error ?? null)?.kind).toBe('permissionDenied');
  });

  it('a verification of a batch is the batch’s, with its own log, and moves it — S-60, S-16', async () => {
    const t = harness();
    t.fake.results.set('npm test', { exitCode: 0 });
    const { runId, run } = await ran(
      t,
      steps(
        `  each:\n    action: foreach\n    items: [a, b]\n    steps:\n      work: { action: notify, message: m }\n${CHECK().replace(/^/gm, '    ')}`,
      ),
    );

    expect(run.status).toBe('succeeded');
    expect([...t.h.runs.logs.keys()]).toEqual([`${runId}/check-1-1`, `${runId}/check-2-1`]);
    expect(run.items.map((item) => [item.status, item.verification?.['passed']])).toEqual([
      ['done', true],
      ['done', true],
    ]);
  });

  it('a final verification failing leaves the batches done — S-65', async () => {
    const t = harness();
    t.fake.results.set('npm run e2e', { exitCode: 2 });
    const { run } = await ran(
      t,
      steps(
        `  each:\n    action: foreach\n    items: [a]\n    steps:\n      work: { action: notify, message: m }\n  final:\n    action: verify\n    command: npm run e2e\n    workspace: /w\n`,
      ),
    );

    expect(run.status).toBe('failed');
    expect(run.items.map((item) => item.status)).toEqual(['done']);
  });

  it('a final verification with no batch done is skipped, saying why — S-67', async () => {
    const t = harness();
    const { run } = await ran(
      t,
      steps(
        `  each:\n    action: foreach\n    items: [a]\n    onItemFailure: skip\n    steps:\n      work: { action: notify, message: m, next: { fail: ruim } }\n${CHECK()}`,
      ),
    );

    expect(run.status).toBe('succeeded');
    expect(run.steps.at(-1)?.output).toEqual({ skipped: true, reason: 'noBatchDone' });
    expect(t.fake.asked).toEqual([]);
  });

  it('a batch with no verification is accepted by its note, with none — S-63', async () => {
    const t = harness();
    const { run } = await ran(
      t,
      steps(
        '  each:\n    action: foreach\n    items: [a]\n    steps:\n      work: { action: notify, message: m }',
      ),
    );

    expect(run.items[0]).toMatchObject({ status: 'done', verification: null });
  });

  it('the command of the workflow is the default; without one, nothing to verify fails — S-62', async () => {
    const t = harness();
    const { run } = await ran(
      t,
      steps(
        '  check:\n    action: verify\n    workspace: /w\n',
        'verify: "{{ inputs.cmd }}"\ninputs:\n  cmd: { type: text, label: C, default: make check }',
      ),
    );
    expect(t.fake.asked[0]?.command).toBe('make check');
    expect(run.status).toBe('succeeded');

    expect(
      keysOf(
        validateSemantics(
          definitionOf(workflowText('steps:\n  check: { action: verify }')).definition,
          snapshot(),
        ).errors,
      ),
    ).toContain('workflow.error.verifyCommandMissing');
  });

  it('runs in the folder of the last session when it names none, and fails without one', async () => {
    const t = harness();
    const { run } = await ran(t, steps('  check: { action: verify, command: npm test }'));
    expect(runErrorOf(run.steps[0]?.error ?? null)).toMatchObject({
      kind: 'verificationFailed',
      params: { cause: 'noWorkspace' },
    });

    const blank = harness();
    const empty = await ran(
      blank,
      steps(
        '  check: { action: verify, command: "{{ inputs.c }}", workspace: /w }',
        'inputs:\n  c: { type: text, label: C, default: " " }',
      ),
    );
    expect(runErrorOf(empty.run.steps[0]?.error ?? null)?.params).toEqual({ cause: 'noCommand' });
  });

  it('the name of a log: the batch or the run, the visit, and the attempt past the first — S-64', () => {
    expect(checkLogName(null, 1)).toBe('check-run-1');
    expect(checkLogName(2, 3)).toBe('check-3-3');
    expect(checkLogName(0, 1, 2)).toBe('check-1-1-2');
  });

  it('a command that cannot start is said, and the verification fails', async () => {
    const t = harness();
    const crashing = new RunCommands({ run: () => Promise.reject(new Error('spawn')) });
    const woke: unknown[] = [];
    crashing.attach(
      (runId, fact) => Promise.resolve(void woke.push([runId, fact.data['result']])),
      (_runId, error) => t.crashes.push(error),
    );
    crashing.start('r1', 'tok', { command: 'x', cwd: '/', timeoutMs: 1, maxBytes: 1 }, {});
    await settle();

    expect(t.crashes).toHaveLength(1);
    expect(woke).toEqual([['r1', expect.objectContaining({ exitCode: null, size: 0 })]]);
  });

  it('a wake that throws is said; an abort kills what runs, once', async () => {
    const pending = new RunCommands({ run: () => new Promise(() => undefined) });
    expect(pending.abort('r1')).toBe(false);
    pending.start('r1', 'tok', { command: 'x', cwd: '/', timeoutMs: 1, maxBytes: 1 }, {});
    expect(pending.isRunning('r1')).toBe(true);
    expect(pending.abort('r1')).toBe(true);
    expect(pending.isRunning('r1')).toBe(false);

    const said: unknown[] = [];
    const throwing = new RunCommands({
      run: () => Promise.resolve({} as CommandResult),
    });
    throwing.attach(
      () => Promise.reject(new Error('wake')),
      (_runId, error) => said.push(error),
    );
    throwing.start('r2', 'tok', { command: 'x', cwd: '/', timeoutMs: 1, maxBytes: 1 }, {});
    await settle();
    expect(said).toHaveLength(1);
  });

  it('runs in the folder of the last session of the run when the step names none', async () => {
    const t = harness();
    const runId = await t.h.run(
      steps(
        `  notice: { action: notify, message: m }\n  work:\n    action: session.start\n    workspace: /home/user/project\n    prompt: p\n    permissions: rules-then-human\n  check: { action: verify, command: npm test }\n`,
      ),
    );
    await t.h.turn(runId, 'S1');
    await settle();

    expect(t.fake.asked[0]?.cwd).toBe('/home/user/project');
    expect((await t.h.read(runId)).status).toBe('succeeded');
  });

  it('a rule that lets it with no id keeps no rule in the output', async () => {
    const t = harness();
    t.rules.verdicts.set('npm test', { outcome: 'allow', ruleId: null, uncovered: [] });
    const { run } = await ran(t, steps(CHECK()));

    expect(run.steps[0]?.output).toMatchObject({ rule: { ids: [], duringRun: false } });
    expect(t.trail[0]?.details['ruleId']).toBeNull();
  });

  it('grants only the parts of a compound line no rule covered — S-53', async () => {
    const t = harness();
    t.rules.verdicts.set('npm test && rm -rf build', {
      outcome: 'ask',
      ruleId: null,
      uncovered: ['rm -rf build'],
    });
    const { runId, run } = await ran(
      t,
      steps(CHECK().replace('command: npm test', 'command: npm test && rm -rf build')),
    );
    await t.h.executor.wake(runId, {
      kind: 'decision',
      reference: String(run.wait?.reference),
      data: { status: 'answered', answers: [{ questionId: 'authorize', selected: ['always'] }] },
    });
    await settle();

    expect(t.rules.granted[0]?.commands).toEqual(['rm -rf build']);
    expect(t.fake.asked[0]?.command).toBe('npm test && rm -rf build');
  });

  it('an answer with no choice runs nothing', async () => {
    const t = harness();
    t.rules.verdicts.set('npm test', { outcome: 'ask', ruleId: null, uncovered: [] });
    const { runId, run } = await ran(t, steps(CHECK()));
    await t.h.executor.wake(runId, {
      kind: 'decision',
      reference: String(run.wait?.reference),
      data: { status: 'answered', answers: [] },
    });
    await settle();

    expect(runErrorOf((await t.h.read(runId)).steps[0]?.error ?? null)?.kind).toBe(
      'permissionDenied',
    );
    expect(t.fake.asked).toEqual([]);
  });

  it('a command past the default deadline, and one that never ran, fail the step', async () => {
    const t = harness();
    t.fake.results.set('npm test', { exitCode: null, timedOut: true });
    const { run } = await ran(t, steps(CHECK()));
    expect(runErrorOf(run.steps[0]?.error ?? null)).toMatchObject({
      kind: 'timeout',
      params: { timeout: 60_000 },
    });
    expect(t.fake.asked[0]?.timeoutMs).toBe(60_000);

    const never = harness();
    never.fake.results.set('npm test', { exitCode: null, aborted: true });
    const aborted = await ran(never, steps(CHECK()));
    expect(runErrorOf(aborted.run.steps[0]?.error ?? null)).toMatchObject({
      kind: 'verificationFailed',
      params: { exitCode: '' },
    });
  });

  it('a run gone is nothing to release', async () => {
    const t = harness();
    expect(await t.release.ended('nope')).toBe(0);
  });
});

/** A scripted outcome, for the types of the harness. */
export type Outcome = ActionOutcome;
