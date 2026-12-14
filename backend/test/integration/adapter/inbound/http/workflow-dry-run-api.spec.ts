import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { truncated } from '../../../../support/app/workflow-cleanup';

/** The example of §9.8: a spec in batches, then one notice. */
const BATCHES = `format: remote-claude/workflow@1
name: Batches
trigger: { on: manual }
inputs:
  spec: { type: text, label: Spec, required: true, example: spec.md }
  batches: { type: list, label: Batches, required: true }
steps:
  each:
    action: foreach
    items: '{{ inputs.batches }}'
    as: batch
    steps:
      tell: { action: notify, message: 'Implement {{ batch }} of {{ inputs.spec }}.' }
  done: { action: notify, message: 'Done.' }
`;

/** A review whose branch reads an output nobody produced. */
const REVIEW = `format: remote-claude/workflow@1
name: Review
trigger: { on: manual }
steps:
  ask:
    action: notify
    message: m
    next:
      - when: { steps.ask.output.ok: { equals: true } }
        goto: ok
      - goto: back
  ok: { action: notify, message: ok, next: end }
  back: { action: notify, message: back }
`;

/**
 * The dry-run of a workflow and the runs of each version, against the real application and a real
 * PostgreSQL (plan 36, B-19, B-20).
 */
describe('the dry-run and the versions routes', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    token = await identity.accessToken({ subject: SUBJECT });
  });

  afterAll(async () => {
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(async () => {
    await truncated(harness, sql`TRUNCATE TABLE "workflows", "workflow_settings" CASCADE`);
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const as = (bearer: string) => ({ authorization: `Bearer ${bearer}` });

  async function created(yaml: string): Promise<string> {
    const response = await http().post('/workflows').set(as(token)).send({ yaml }).expect(201);
    return response.body.id as string;
  }

  it('walks the batches with the prompts interpolated, and runs, notifies and records nothing — S-96, S-97', async () => {
    const id = await created(BATCHES);
    const response = await http()
      .post(`/workflows/${id}/dry-run`)
      .set(as(token))
      .send({ inputs: { spec: 'spec.md', batches: ['models', 'routes', 'screens'] } })
      .expect(200);

    expect(response.body).toMatchObject({ status: 'finished', end: 'end', pending: null });
    expect(response.body.batches).toEqual([
      { loop: 'each', labels: ['models', 'routes', 'screens'] },
    ]);
    expect(
      (response.body.path as { step: string; prompt: string | null }[]).map((step) => step.prompt),
    ).toEqual([
      null,
      'Implement models of spec.md.',
      'Implement routes of spec.md.',
      'Implement screens of spec.md.',
      'Done.',
    ]);

    const runs = await http().get('/workflow-runs').set(as(token)).expect(200);
    expect(runs.body.items).toEqual([]);
    const notices = await http().get('/notifications').set(as(token)).expect(200);
    expect(JSON.stringify(notices.body)).not.toContain('Done.');
  });

  it('walks the text on the editor, saved or not, and a version — S-98', async () => {
    const id = await created(REVIEW);
    const unsaved = REVIEW.replace('next: end', 'next: back');
    const fromText = await http()
      .post(`/workflows/${id}/dry-run`)
      .set(as(token))
      .send({ yaml: unsaved, choices: [{ key: 'ask/-/1', branch: 0 }] })
      .expect(200);
    expect((fromText.body.path as { step: string }[]).map((step) => step.step)).toEqual([
      'ask',
      'ok',
      'back',
    ]);

    const fromVersion = await http()
      .post(`/workflows/${id}/dry-run`)
      .set(as(token))
      .send({ version: 1, choices: [{ key: 'ask/-/1', branch: 0 }] })
      .expect(200);
    expect((fromVersion.body.path as { step: string }[]).map((step) => step.step)).toEqual([
      'ask',
      'ok',
    ]);
  });

  it('stops at a condition with no example and goes on with the choice, or always the first — S-100', async () => {
    const id = await created(REVIEW);
    const stopped = await http()
      .post(`/workflows/${id}/dry-run`)
      .set(as(token))
      .send({})
      .expect(200);
    expect(stopped.body).toMatchObject({
      status: 'pending',
      pending: { key: 'ask/-/1', step: 'ask' },
    });

    const first = await http()
      .post(`/workflows/${id}/dry-run`)
      .set(as(token))
      .send({ firstBranch: true })
      .expect(200);
    expect(first.body.status).toBe('finished');
  });

  it('refuses inputs that do not match the ones declared, each in details — S-104', async () => {
    const id = await created(BATCHES);
    const response = await http()
      .post(`/workflows/${id}/dry-run`)
      .set(as(token))
      .send({ inputs: { batches: 'not a list' } })
      .expect(400);

    expect(response.body.error.code).toBe('INVALID_INPUT');
    expect(response.body.error.details).toEqual(
      expect.arrayContaining([expect.objectContaining({ field: 'spec' })]),
    );
  });

  it('refuses a text that is no workflow, a workflow of no one, and a loop with no way out', async () => {
    const id = await created(REVIEW);
    const invalid = await http()
      .post(`/workflows/${id}/dry-run`)
      .set(as(token))
      .send({ yaml: 'steps: [' })
      .expect(409);
    expect(invalid.body.error.code).toBe('WORKFLOW_INVALID');

    await http().post('/workflows/nope/dry-run').set(as(token)).send({}).expect(404);

    const loop = REVIEW.replace(
      'back: { action: notify, message: back }',
      'back: { action: notify, message: b, maxVisits: 100000, next: ok }',
    ).replace(
      'ok: { action: notify, message: ok, next: end }',
      'ok: { action: notify, message: ok, maxVisits: 100000, next: back }',
    );
    const spinning = await http()
      .post(`/workflows/${id}/dry-run`)
      .set(as(token))
      .send({ yaml: loop, firstBranch: true })
      .expect(422);
    expect(spinning.body.error).toMatchObject({
      code: 'WORKFLOW_DRY_RUN_STEP_LIMIT',
      params: { limit: 2000 },
    });
  });

  it('answers the same twice for the same request — S-106', async () => {
    const id = await created(BATCHES);
    const ask = { inputs: { spec: 's', batches: ['a', 'b'] } };
    const one = await http().post(`/workflows/${id}/dry-run`).set(as(token)).send(ask).expect(200);
    const two = await http().post(`/workflows/${id}/dry-run`).set(as(token)).send(ask).expect(200);
    expect(two.body).toEqual(one.body);
  });

  it('says how many runs used each version — S-91', async () => {
    const id = await created(REVIEW);
    const list = await http().get(`/workflows/${id}/versions`).set(as(token)).expect(200);
    expect(list.body.items).toEqual([expect.objectContaining({ number: 1, runs: 0 })]);
  });
});
