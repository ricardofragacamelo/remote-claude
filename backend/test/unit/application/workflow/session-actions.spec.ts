import { describe, expect, it } from 'vitest';

import { actionsHarness, sessionStart, steps } from '../../../support/workflow/actions-harness';

const SCHEMA =
  '    output:\n      schema:\n        verdict: { type: enum, enum: [ok, bad] }\n        notes: { type: text, optional: true }\n';

describe('session.start — plan 32, B-26', () => {
  it('opens with the run as origin, prompts it filled, and gives the turn back — S-128', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(sessionStart('work')));
    let run = await h.read(runId);

    expect(run.status).toBe('waiting');
    expect(run.wait).toEqual({ kind: 'turn', reference: 'S1', until: null });
    expect(run.sessions).toBe(1);
    expect(h.sessions.opened[0]).toMatchObject({
      userId: run.userId,
      runId,
      depth: run.depth,
      workspace: '/home/user/project',
      permissions: 'rules-then-human',
      allow: [],
      outputSchema: null,
      resume: null,
    });
    expect(h.sessions.prompts).toEqual([{ sessionId: 'S1', text: `faça a tarefa de ${runId}` }]);
    expect(run.steps[0]?.prompt).toBe(`faça a tarefa de ${runId}`);

    await h.turn(runId, 'S1', { lastMessage: 'pronto', costUsd: '0.25' });
    run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.steps[0]?.output).toEqual({
      sessionId: 'S1',
      conversation: { engine: 'claude', id: 'conv-1' },
      text: 'pronto',
      structured: null,
      costUsd: '0.25',
    });
    expect(run.steps[0]?.session?.id).toBe('S1');
  });

  it('opens as the agent of the workflow where the step names none, the step`s own over it', async () => {
    const h = actionsHarness();
    const head = 'model: opus\neffort: high';
    await h.run(steps(sessionStart('inherits'), head));
    await h.run(steps(sessionStart('own', '    model: sonnet\n    effort: low\n'), head));

    expect(h.sessions.opened[0]).toMatchObject({ engine: null, model: 'opus', effort: 'high' });
    expect(h.sessions.opened[1]).toMatchObject({ model: 'sonnet', effort: 'low' });
  });

  it('closes the session once the output is in, unless closeAfter is false — S-129', async () => {
    const h = actionsHarness();
    const closing = await h.run(steps(sessionStart('work')));
    await h.turn(closing, 'S1');
    expect(h.sessions.closed).toEqual(['S1']);

    const keeping = await h.run(steps(sessionStart('work', '    closeAfter: false\n')));
    await h.turn(keeping, 'S2');
    expect(h.sessions.closed).toEqual(['S1']);
    expect(h.sessions.isLive('S2')).toBe(true);
  });

  it('waits for the close with waitFor close, and goes on at once with none — S-130', async () => {
    const h = actionsHarness();
    const close = await h.run(steps(sessionStart('work', '    waitFor: close\n')));
    expect((await h.read(close)).wait?.kind).toBe('close');
    await h.turn(close, 'S1');
    expect((await h.read(close)).status).toBe('waiting');
    await h.closed(close, 'S1');
    expect((await h.read(close)).status).toBe('succeeded');

    const none = await h.run(steps(sessionStart('work', '    waitFor: none\n')));
    const run = await h.read(none);
    expect(run.status).toBe('succeeded');
    expect(run.steps[0]?.output).toMatchObject({ sessionId: 'S2', text: null });
  });

  it('waits for a slot without one, and opens when one is freed, counted once — S-132', async () => {
    const h = actionsHarness();
    h.sessions.capacity = 0;
    const runId = await h.run(steps(sessionStart('work')));
    let run = await h.read(runId);

    expect(run.status).toBe('waiting');
    expect(run.wait).toMatchObject({ kind: 'capacity', reference: null });
    expect(run.steps[0]?.waitingFor).toBe('capacity');

    h.sessions.capacity = 1;
    await h.executor.capacityFreed();
    run = await h.read(runId);
    expect(run.wait).toMatchObject({ kind: 'turn', reference: 'S1' });
    expect(run.sessions).toBe(1);
  });

  it('fails with sessionFailed when the engine refuses, or the turn ends badly — S-133', async () => {
    const h = actionsHarness();
    h.sessions.failWith = new TypeError('spawn failed');
    const refused = await h.run(steps(sessionStart('work')));
    let run = await h.read(refused);
    expect(run.status).toBe('failed');
    expect(run.steps[0]?.error).toMatchObject({
      kind: 'sessionFailed',
      params: { cause: 'TypeError' },
    });

    const crashed = await h.run(steps(sessionStart('work')));
    await h.turn(crashed, 'S1', { outcome: 'failed' });
    run = await h.read(crashed);
    expect(run.steps[0]?.error).toMatchObject({
      kind: 'sessionFailed',
      params: { cause: 'failed' },
    });
  });

  it('gives the structured output back, checked again here — S-125', async () => {
    const h = actionsHarness();
    const good = await h.run(steps(sessionStart('judge', SCHEMA)));
    expect(h.sessions.opened[0]?.outputSchema).toEqual({
      type: 'object',
      properties: {
        verdict: { type: 'string', enum: ['ok', 'bad'] },
        notes: { type: 'string' },
      },
      required: ['verdict'],
      additionalProperties: false,
    });
    await h.turn(good, 'S1', { structured: { verdict: 'ok' } });
    expect((await h.read(good)).steps[0]?.output).toMatchObject({
      structured: { verdict: 'ok' },
    });

    const bad = await h.run(steps(sessionStart('judge', SCHEMA)));
    await h.turn(bad, 'S2', { structured: { verdict: 'maybe' } });
    expect((await h.read(bad)).steps[0]?.error).toMatchObject({
      kind: 'invalidOutput',
      params: { field: 'verdict', expected: 'enum' },
    });
  });

  it('fails with invalidOutput, retry offered, when the engine gave up on the schema — S-126', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(sessionStart('judge', SCHEMA)));
    await h.turn(runId, 'S1', { outcome: 'failed', outputInvalid: true });
    const error = (await h.read(runId)).steps[0]?.error;

    expect(error).toMatchObject({ kind: 'invalidOutput', params: { field: '$' } });
    expect(error?.['remediations']).toEqual(['retry', 'stop']);
  });

  it('opens the conversation of the step again on resumeConversation, and a written resume', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(sessionStart('work')));
    await h.turn(runId, 'S1', { outcome: 'failed' });
    await h.remediations.apply({
      runId,
      userId: (await h.read(runId)).userId,
      error: 1,
      action: 'resumeConversation',
      from: 'web',
    });
    await h.executor.advance(runId);

    expect(h.sessions.opened[1]?.resume).toEqual({ engine: 'claude', id: 'conv-1' });

    const written = await h.run(
      steps(sessionStart('work', '    engine: claude\n    resume: "conversa-7"\n')),
    );
    expect(written).not.toBe(runId);
    expect(h.sessions.opened.at(-1)?.resume).toEqual({ engine: 'claude', id: 'conversa-7' });
  });
});

describe('session.prompt, session.interrupt and session.close — plan 32, B-26', () => {
  const FLOW = `${sessionStart('open', '    closeAfter: false\n')}  more:\n    action: session.prompt\n    session: "{{ steps.open.output.sessionId }}"\n    prompt: "e mais"\n  stop:\n    action: session.interrupt\n    session: "{{ steps.open.output.sessionId }}"\n  done:\n    action: session.close\n    session: "{{ steps.open.output.sessionId }}"\n`;

  it('prompts a session of the run, then interrupts and closes it', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(FLOW));
    await h.turn(runId, 'S1');
    expect(h.sessions.prompts.at(-1)).toEqual({ sessionId: 'S1', text: 'e mais' });

    await h.turn(runId, 'S1', { lastMessage: 'feito', costUsd: '0.10' });
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.steps[1]?.output).toMatchObject({ text: 'feito', costUsd: '0.10' });
    expect(h.sessions.interrupted).toEqual(['S1']);
    expect(h.sessions.closed).toEqual(['S1']);
  });

  it('answers a session.prompt against the schema of the session that opened it — D-25', async () => {
    const h = actionsHarness();
    const runId = await h.run(
      steps(
        `${sessionStart('open', `${SCHEMA}    closeAfter: false\n`)}  more:\n    action: session.prompt\n    session: "{{ steps.open.output.sessionId }}"\n    prompt: "de novo"\n`,
      ),
    );
    await h.turn(runId, 'S1', { structured: { verdict: 'ok' } });
    await h.turn(runId, 'S1', { structured: { verdict: 'ok', extra: 1 } });

    expect((await h.read(runId)).steps[1]?.error).toMatchObject({
      kind: 'invalidOutput',
      params: { field: 'extra', expected: 'absent' },
    });
  });

  it('refuses a session that is not the run’s nor its trigger’s — S-131', async () => {
    const h = actionsHarness();
    h.sessions.live.add('S-other');
    const runId = await h.run(
      steps('  more:\n    action: session.prompt\n    session: S-other\n    prompt: oi\n'),
    );
    const run = await h.read(runId);

    expect(run.status).toBe('failed');
    expect(run.steps[0]?.error).toMatchObject({
      kind: 'sessionFailed',
      params: { cause: 'notRunSession' },
    });
    expect(h.sessions.prompts).toEqual([]);
  });

  it('refuses a session of the run that closed, and closes a closed one as done', async () => {
    const h = actionsHarness();
    const runId = await h.run(steps(FLOW.replace('closeAfter: false', 'closeAfter: true')));
    await h.turn(runId, 'S1');
    const run = await h.read(runId);

    expect(run.steps[1]?.error).toMatchObject({
      kind: 'sessionFailed',
      params: { cause: 'closed' },
    });

    const closing = await h.run(
      steps(
        `${sessionStart('open')}  done:\n    action: session.close\n    session: "{{ steps.open.output.sessionId }}"\n`,
      ),
    );
    await h.turn(closing, 'S2');
    expect((await h.read(closing)).status).toBe('succeeded');
  });

  it('takes the session of the trigger as the run’s own', async () => {
    const h = actionsHarness();
    h.sessions.live.add('S-trigger');
    const workflowId = await h.active(
      'format: remote-claude/workflow@1\nname: Gatilho\ntrigger: { on: session.turnCompleted }\nsteps:\n  ask:\n    action: session.prompt\n    session: "{{ trigger.session.id }}"\n    prompt: continue\n    waitFor: none\n',
    );
    const entry = h.index.entry(workflowId);
    const admitted = await h.admission.admit(
      entry as NonNullable<typeof entry>,
      {
        on: 'session.turnCompleted',
        eventId: 'e-1',
        userId: entry?.userId ?? '',
        depth: 0,
        data: { session: { id: 'S-trigger', conversation: { engine: 'claude', id: 'c-t' } } },
      },
      null,
    );
    const runId = admitted.kind === 'created' ? admitted.runId : '';
    await h.executor.advance(runId);
    const run = await h.read(runId);

    expect(run.status).toBe('succeeded');
    expect(run.steps[0]?.output).toMatchObject({
      sessionId: 'S-trigger',
      conversation: { engine: 'claude', id: 'c-t' },
    });
    expect(h.sessions.prompts).toEqual([{ sessionId: 'S-trigger', text: 'continue' }]);
  });
});
