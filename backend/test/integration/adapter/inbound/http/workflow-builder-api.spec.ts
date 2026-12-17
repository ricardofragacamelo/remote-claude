import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { CloseSessionUseCase, SessionRegistry } from '@application/session';
import { UserId } from '@domain/auth';
import { SUBJECT } from '../../../../support/app/test-app';
import { waitFor } from '../../../../support/app/wait-for';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const VALID = workflowText('Avisar', '  hello:\n    action: notify\n    message: "oi"\n');
const BROKEN = workflowText('Avisar', '  hello:\n    action: notify\n');

/**
 * The workflow assistant against the real application — the session module, the adapter of the
 * engine over the scripted SDK, the facts on the bus, the trail (plan 38, F2).
 */
describe('the conversations with the workflow assistant', () => {
  let w: WorkflowApp;
  let workflowId: string;

  beforeAll(async () => {
    w = await startWorkflowApp({ RC_SESSION_MAX_CONCURRENT: '2' });
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    for (const live of w.harness.app.get(SessionRegistry).all()) {
      await w.harness.app
        .get(CloseSessionUseCase)
        .execute(live.session.id.value, UserId.create(SUBJECT));
    }
    await w.reset();
    const created = await w.http().post('/workflows').set(w.auth()).send({ yaml: VALID });
    workflowId = created.body.id as string;
  });

  /** The answers of the turns, in order — the last one repeats. */
  function answers(...outputs: (Record<string, unknown> | 'retriesExhausted')[]): void {
    const queue = [...outputs];
    Object.defineProperty(w.script, 'structuredOutput', {
      configurable: true,
      enumerable: true,
      get: () => (queue.length > 1 ? queue.shift() : queue[0]),
    });
  }

  const open = (body: Record<string, unknown> = {}) =>
    w
      .http()
      .post('/workflow-builder/conversations')
      .set(w.auth())
      .send({ workflowId, workspace: w.root, locale: 'pt-BR', ...body });

  const read = (id: string) => w.http().get(`/workflow-builder/conversations/${id}`).set(w.auth());

  /** The conversation once it stops thinking — what the web polls for (D-08). */
  async function settled(id: string) {
    const body = await waitFor(
      `conversation ${id} settles`,
      async () => (await read(id)).body as { state: string; turns: Record<string, unknown>[] },
      (conversation) => conversation.state !== 'thinking' && conversation.state !== 'fixing',
      15_000,
    );
    return body;
  }

  it('opens an idle conversation on a read-only session of origin `builder` — S-32, S-12, S-15, S-16', async () => {
    const opened = await open();

    expect(opened.status).toBe(201);
    expect(opened.body).toMatchObject({
      workflowId,
      workspace: w.root,
      model: null,
      state: 'idle',
      round: 0,
      maxRounds: 3,
      endedReason: null,
      turns: [],
    });
    const [live] = w.harness.app.get(SessionRegistry).all();
    expect(live?.session.startedBy).toEqual({ kind: 'builder', workflowId });
    expect(live?.session.permissionMode).toBe('readOnly');
    expect(live?.session.approval.policy).toBe('rulesOnly');
    const listed = await w
      .http()
      .get(`/sessions?workspacePath=${encodeURIComponent(w.root)}`)
      .set(w.auth());
    expect(listed.body.sessions[0]).toMatchObject({ origin: 'builder', workflowId });
    const origins = await w.query<{ origin_kind: string }>(
      sql`SELECT origin_kind FROM session_origins WHERE session_id = ${opened.body.sessionId as string}`,
    );
    expect(origins).toEqual([{ origin_kind: 'builder' }]);
  });

  it('opens as the agent chosen — engine, effort — and says it back; a malformed one is refused (ADR-034)', async () => {
    const opened = await open({ engine: 'claude', effort: 'high' });

    expect(opened.status).toBe(201);
    expect(opened.body).toMatchObject({ engine: 'claude', model: null, effort: 'high' });
    expect(w.harness.app.get(SessionRegistry).all()).toHaveLength(1);
    expect((await open({ effort: 7 })).status).toBe(400);
    expect((await open({ engine: '' })).status).toBe(400);
  });

  it('refuses a workflow that is not there, a folder out of the allowed ones and a bad body — S-33, S-18, S-03', async () => {
    expect((await open({ workflowId: 'NOPE' })).status).toBe(404);
    expect((await open({ workflowId: 'NOPE' })).body.error.code).toBe('WORKFLOW_NOT_FOUND');
    expect((await open({ workspace: '/etc' })).status).toBe(403);
    expect((await open({ locale: 'fr' })).status).toBe(400);
    expect((await open({ extra: 1 })).status).toBe(400);
    expect(w.harness.app.get(SessionRegistry).all()).toHaveLength(0);
  });

  it('answers a request with a valid proposal and its graph, the context in the first prompt — S-34, S-35, S-37, S-23', async () => {
    answers({ reply: 'Aqui está.', yaml: VALID });
    const { body: conversation } = await open();
    const sent = await w
      .http()
      .post(`/workflow-builder/conversations/${conversation.id as string}/turns`)
      .set(w.auth())
      .send({ prompt: 'um aviso', yaml: '' });

    expect(sent.status).toBe(202);
    expect(sent.body.turns[0]).toMatchObject({ prompt: 'um aviso' });
    const done = await settled(conversation.id as string);
    expect(done.state).toBe('ready');
    expect(done.turns[0]).toMatchObject({
      status: 'answered',
      reply: 'Aqui está.',
      proposal: { yaml: VALID, valid: true, errors: [], rounds: 0 },
    });
    expect((done.turns[0]?.['proposal'] as { graph: unknown }).graph).toMatchObject({
      nodes: expect.any(Array),
    });
    expect(w.record.prompts.at(-1)).toContain('# The workflow@1 language');
    expect(w.record.options?.outputFormat).toMatchObject({ type: 'json_schema' });
  });

  it('sends a broken proposal back until it passes — S-43, S-44, S-49', async () => {
    answers({ reply: 'Aqui.', yaml: BROKEN }, { reply: 'Corrigido.', yaml: VALID });
    const { body: conversation } = await open();
    await w
      .http()
      .post(`/workflow-builder/conversations/${conversation.id as string}/turns`)
      .set(w.auth())
      .send({ prompt: 'um aviso', yaml: '' })
      .expect(202);

    const done = await settled(conversation.id as string);
    expect(done.turns[0]).toMatchObject({ reply: 'Aqui.', proposal: { valid: true, rounds: 1 } });
    expect(w.record.prompts.at(-1)).toContain('round 1 of 3');
    const validated = await w
      .http()
      .post('/workflows/validate')
      .set(w.auth())
      .send({ yaml: VALID });
    expect(validated.body.valid).toBe(true);
  });

  it('replays the recordings a request names to the correction the backend sends on its own — plan 38, B-17', async () => {
    const { body: conversation } = await open();
    await w
      .http()
      .post(`/workflow-builder/conversations/${conversation.id as string}/turns`)
      .set(w.auth())
      .send({
        prompt: '[fixtures~:builder-broken-turn,builder-valid-turn] notify the team',
        yaml: '',
      })
      .expect(202);

    const done = await settled(conversation.id as string);
    expect(done.turns[0]).toMatchObject({
      reply: 'Here is a workflow that notifies the team.',
      proposal: { valid: true, rounds: 1 },
    });
    expect((done.turns[0]?.['proposal'] as { yaml: string }).yaml).toContain('message: "Done"');
  });

  it('marks the proposal after the last round, and fails an output the engine gave up on — S-45, S-40', async () => {
    answers({ reply: 'Aqui.', yaml: BROKEN });
    const { body: conversation } = await open();
    const id = conversation.id as string;
    await w
      .http()
      .post(`/workflow-builder/conversations/${id}/turns`)
      .set(w.auth())
      .send({ prompt: 'p', yaml: '' })
      .expect(202);
    const gaveUp = await settled(id);
    expect(gaveUp.turns[0]).toMatchObject({ proposal: { valid: false, rounds: 3 } });

    answers('retriesExhausted');
    await w
      .http()
      .post(`/workflow-builder/conversations/${id}/turns`)
      .set(w.auth())
      .send({ prompt: 'q', yaml: VALID })
      .expect(202);
    const failed = await settled(id);
    expect(failed.turns[1]).toMatchObject({
      status: 'failed',
      failure: { code: 'WORKFLOW_BUILDER_OUTPUT_INVALID' },
    });
  });

  it('ends the session with the conversation, twice is 204, and the trail has it without a text — S-39, S-38, S-59', async () => {
    answers({ reply: 'r', yaml: null });
    const { body: conversation } = await open();
    const id = conversation.id as string;
    await w
      .http()
      .post(`/workflow-builder/conversations/${id}/turns`)
      .set(w.auth())
      .send({ prompt: 'o segredo', yaml: '' })
      .expect(202);
    await settled(id);

    await w.http().delete(`/workflow-builder/conversations/${id}`).set(w.auth()).expect(204);
    await w.http().delete(`/workflow-builder/conversations/${id}`).set(w.auth()).expect(204);
    const gone = await read(id);
    expect(gone.status).toBe(404);
    expect(gone.body.error.code).toBe('WORKFLOW_BUILDER_NOT_FOUND');
    await waitFor(
      'the session closes',
      () => Promise.resolve(w.harness.app.get(SessionRegistry).all().length),
      (count) => count === 0,
      5_000,
    );
    // Only this conversation's facts: the session of the test before is closed by `beforeEach`, and
    // its close may reach the trail after the reset.
    const facts = await w.query<{ kind: string; details: Record<string, unknown> }>(
      sql`SELECT kind, details FROM audit_events WHERE kind LIKE 'workflow.builder%' AND details->>'conversation' = ${id} ORDER BY id`,
    );
    expect(facts.map((fact) => fact.kind)).toEqual([
      'workflow.builderOpened',
      'workflow.builderClosed',
    ]);
    expect(JSON.stringify(facts)).not.toContain('o segredo');
  });

  it('refuses a request without a text and an id that is not one — S-04', async () => {
    const { body: conversation } = await open();
    await w
      .http()
      .post(`/workflow-builder/conversations/${conversation.id as string}/turns`)
      .set(w.auth())
      .send({ prompt: 'p' })
      .expect(400);
    await w.http().get('/workflow-builder/conversations/..%2Fx').set(w.auth()).expect(400);
  });
});
