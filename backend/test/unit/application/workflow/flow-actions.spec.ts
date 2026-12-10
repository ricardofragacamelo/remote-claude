import { describe, expect, it } from 'vitest';

import { CONDITION_LOOK_MS } from '@application/workflow';
import { settle } from '../../../support/workflow/engine-harness';
import { actionsHarness, steps } from '../../../support/workflow/actions-harness';

describe('notify — plan 32, B-28', () => {
  it('says the owner’s words where the step names, and what got there — S-140', async () => {
    const h = actionsHarness();
    const runId = await h.run(
      steps(
        '  tell:\n    action: notify\n    message: "pronto: {{ run.id }}"\n    severity: success\n    channels: [center, push]\n',
      ),
    );
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.steps[0]?.output).toEqual({ delivered: ['center', 'push'] });
    expect(h.notifier.messages[0]).toMatchObject({
      runId,
      seq: 1,
      workflowName: 'Acoes',
      message: `pronto: ${runId}`,
      severity: 'success',
      channels: ['center', 'push'],
    });
  });

  it('goes to the centre alone when the step names no channel, as info', async () => {
    const h = actionsHarness();
    await h.run(steps('  tell: { action: notify, message: oi }\n'));

    expect(h.notifier.messages[0]).toMatchObject({ channels: ['center'], severity: 'info' });
  });

  it('fails with deliveryFailed when the centre could not keep it', async () => {
    const h = actionsHarness();
    h.notifier.failing = true;
    const runId = await h.run(steps('  tell: { action: notify, message: oi, channels: [push] }\n'));

    expect((await h.read(runId)).steps[0]?.error).toMatchObject({
      kind: 'deliveryFailed',
      params: { channels: 'push' },
    });
  });
});

const DECIDE =
  '  ask:\n    action: decision.request\n    title: Seguir?\n    context: "a execução {{ run.id }}"\n    questions:\n      - prompt: Seguimos?\n        options: [Sim, Não]\n';

describe('decision.request — plan 32, B-28, D-27', () => {
  it('opens a decision linked to the run, waits, and wakes with the answer — S-141', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(DECIDE));
    let run = await h.read(runId);
    const decisionId = h.desk.opened.length === 1 ? `D-${runId}-1-1` : '';

    expect(run.status).toBe('waiting');
    expect(run.wait).toMatchObject({ kind: 'decision', reference: decisionId });
    expect(run.decisions).toEqual([{ decisionId, stepSeq: 1, step: 'ask', itemIndex: null }]);
    expect(h.desk.opened[0]).toMatchObject({
      title: 'Seguir?',
      context: `a execução ${runId}`,
      blocks: 'run',
      deadline: null,
      onDeadline: null,
    });

    const answers = [{ questionId: 'q1', selected: ['o1'], text: null, other: null }];
    await h.executor.wake(runId, {
      kind: 'decision',
      reference: decisionId,
      data: { status: 'answered', answers, by: 'user', from: 'mobile' },
    });
    run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.steps[0]?.output).toEqual({
      answers,
      lists: {},
      by: 'user',
      from: 'mobile',
      note: null,
    });
  });

  it('wakes once when the answer arrives twice — S-142', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(`${DECIDE}  after: { action: notify, message: m }\n`));
    const fact = {
      kind: 'decision' as const,
      reference: `D-${runId}-1-1`,
      data: { status: 'answered', answers: [], by: 'user', from: 'web' },
    };
    const woke = await Promise.all([h.executor.wake(runId, fact), h.executor.wake(runId, fact)]);

    expect(woke.filter(Boolean)).toHaveLength(1);
    expect(h.notifier.messages).toHaveLength(1);
    expect((await h.read(runId)).steps.map((entry) => entry.step)).toEqual(['ask', 'after']);
  });

  it('fails with timeout when the deadline closed it unanswered, with its deadline said', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(`${DECIDE}    deadline: 2h\n    onDeadline: stop\n`));
    expect(h.desk.opened[0]).toMatchObject({
      deadline: new Date(h.clock.now().getTime() + 7_200_000),
      onDeadline: 'stop',
    });
    await h.executor.wake(runId, {
      kind: 'decision',
      reference: `D-${runId}-1-1`,
      data: { status: 'expired' },
    });

    expect((await h.read(runId)).steps[0]?.error).toMatchObject({ kind: 'timeout' });
  });

  it('answers with the recommendation by default when a deadline is written', async () => {
    const h = actionsHarness();
    await h.run(steps(`${DECIDE}    deadline: 30m\n    blocks: item\n`));

    expect(h.desk.opened[0]).toMatchObject({ onDeadline: 'recommended', blocks: 'item' });
  });
});

describe('wait — plan 32, B-28', () => {
  it('waits for a time and goes on at its end — S-143', async () => {
    const h = actionsHarness();
    const runId = await h.run(
      steps('  pause: { action: wait, for: 5m }\n  next: { action: notify, message: m }\n'),
    );
    let run = await h.read(runId);

    expect(run.status).toBe('waiting');
    expect(run.wait).toEqual({
      kind: 'time',
      reference: null,
      until: new Date(h.clock.now().getTime() + 300_000),
    });

    await h.scheduler.advance(299_000);
    expect((await h.read(runId)).status).toBe('waiting');
    await h.scheduler.advance(1_000);
    run = await h.read(runId);
    expect(run.status).toBe('succeeded');
    expect(h.notifier.messages).toHaveLength(1);
  });

  it('looks at a condition until it holds, and fails at the step’s timeout first — S-143', async () => {
    const h = actionsHarness();
    const holds = await h.run(
      steps(
        '  look:\n    action: wait\n    until: { run.id: { exists: true } }\n    timeout: 1m\n',
      ),
    );
    expect((await h.read(holds)).status).toBe('succeeded');

    const never = await h.run(
      steps(
        '  look:\n    action: wait\n    until: { inputs.go: { equals: true } }\n    timeout: 1m\n',
      ),
    );
    let run = await h.read(never);
    expect(run.wait).toMatchObject({ kind: 'condition' });

    await h.scheduler.advance(CONDITION_LOOK_MS);
    run = await h.read(never);
    expect(run.status).toBe('waiting');

    await h.scheduler.advance(60_000);
    run = await h.read(never);
    expect(run.status).toBe('failed');
    expect(run.steps[0]?.error).toMatchObject({ kind: 'timeout' });
  });

  it('arms its own look again after a restart', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps('  pause: { action: wait, for: 1m }\n'));
    await h.recovery.recover();
    // The run's own deadline, and the end of the wait — each armed once, not twice.
    expect(h.executor.armed).toBe(2);
    await h.scheduler.advance(60_000);
    await settle();

    expect((await h.read(runId)).status).toBe('succeeded');
  });
});

describe('workflow.run — plan 32, B-28', () => {
  const CHILD =
    'format: remote-claude/workflow@1\nname: Filho\ntrigger: { on: manual }\ninputs:\n  alvo: { type: text, label: Alvo, required: true }\nsteps:\n  tell: { action: notify, message: "{{ inputs.alvo }}" }\n';

  it('runs the child one level deeper with its inputs, and gives its outputs back — S-144', async () => {
    const h = actionsHarness();
    await h.active(CHILD);
    const parent = await h.run(
      steps(
        '  sub:\n    action: workflow.run\n    workflow: Filho\n    inputs: { alvo: "de {{ run.id }}" }\n',
      ),
    );
    let run = await h.read(parent);
    const childId = run.wait?.reference as string;

    expect(run.wait?.kind).toBe('run');
    const child = await h.read(childId);
    expect(child).toMatchObject({ parentRunId: parent, depth: run.depth + 1 });
    expect(child.inputs).toEqual({ alvo: `de ${parent}` });

    await h.executor.advance(childId);
    await h.executor.wake(parent, {
      kind: 'run',
      reference: childId,
      data: { status: 'succeeded' },
    });
    run = await h.read(parent);

    expect(run.status).toBe('succeeded');
    expect(run.steps[0]?.output).toEqual({
      runId: childId,
      steps: { tell: { delivered: ['center'] } },
    });
  });

  it('fails when the child failed', async () => {
    const h = actionsHarness();
    await h.active(CHILD);
    h.notifier.failing = true;
    const parent = await h.run(
      steps('  sub:\n    action: workflow.run\n    workflow: Filho\n    inputs: { alvo: x }\n'),
    );
    const childId = (await h.read(parent)).wait?.reference as string;
    await h.executor.advance(childId);
    await h.executor.wake(parent, { kind: 'run', reference: childId, data: { status: 'failed' } });

    expect((await h.read(parent)).steps[0]?.error).toMatchObject({
      kind: 'sessionFailed',
      params: { cause: 'childRun', status: 'failed' },
    });
  });

  it('fails on a workflow that is not active, or past maxDepth — S-145', async () => {
    const h = actionsHarness();
    const missing = await h.run(steps('  sub: { action: workflow.run, workflow: Ninguem }\n'));
    expect((await h.read(missing)).steps[0]?.error).toMatchObject({
      kind: 'definitionChanged',
      params: { workflow: 'Ninguem' },
    });

    await h.active(
      CHILD.replace('trigger: { on: manual }', 'trigger: { on: manual }\nlimits: { maxDepth: 1 }'),
    );
    const deep = await h.run(
      steps('  sub:\n    action: workflow.run\n    workflow: Filho\n    inputs: { alvo: x }\n'),
    );
    expect((await h.read(deep)).steps[0]?.error).toMatchObject({
      kind: 'limitExceeded',
      params: { limit: 'depth', workflow: 'Filho' },
    });
  });
});
