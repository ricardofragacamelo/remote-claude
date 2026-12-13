import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import request from 'supertest';

import type { SessionFact } from '@application/shared';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { truncated } from '../../../../support/app/workflow-cleanup';
import { waitFor } from '../../../../support/app/wait-for';

const FORM = `format: remote-claude/workflow@1
name: Disparar
trigger: { on: manual }
inputs:
  spec: { type: text, label: Spec, required: true }
limits: { concurrency: queue, maxRunsPerHour: 3 }
steps:
  tell: { action: notify, message: m }
`;

const ON_TURN = `format: remote-claude/workflow@1
name: Revisar
trigger:
  on: session.turnCompleted
  where: { workspace: /srv/projects/app, lastMessage: { contains: concluída } }
limits: { concurrency: queue }
steps:
  tell: { action: notify, message: m }
`;

/**
 * The triggers against the real application — the route of a manual run, and a fact on the real bus
 * creating a run in a real PostgreSQL (plan 32, B-17, B-18).
 */
describe('the triggers of the workflows', () => {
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
    await truncated(
      harness,
      sql`TRUNCATE TABLE "workflows", "workflow_runs", "workflow_settings" CASCADE`,
    );
  });

  const http = (): request.Agent => request(harness.app.getHttpServer());

  async function active(yaml: string): Promise<string> {
    const created = await http()
      .post('/workflows')
      .set({ authorization: `Bearer ${token}` })
      .send({ yaml })
      .expect(201);
    await http()
      .post(`/workflows/${created.body.id as string}/activation`)
      .set({ authorization: `Bearer ${token}` })
      .send({ version: 1, contentHash: created.body.latest.head.contentHash })
      .expect(200);
    return created.body.id as string;
  }

  async function runs(): Promise<{ id: string; trigger: Record<string, unknown> }[]> {
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    return (
      await db.execute<{ id: string; trigger: Record<string, unknown> }>(
        sql`SELECT id, trigger FROM workflow_runs ORDER BY created_at`,
      )
    ).rows;
  }

  it('runs it by hand with its inputs: 202 with the run — S-77', async () => {
    const id = await active(FORM);

    const started = await http()
      .post(`/workflows/${id}/runs`)
      .set({ authorization: `Bearer ${token}` })
      .send({ inputs: { spec: 's' } })
      .expect(202);
    expect(started.body).toEqual({ runId: expect.any(String), held: false });
    expect((await runs())[0]).toMatchObject({
      id: started.body.runId,
      trigger: { on: 'manual', from: 'web' },
    });
  });

  it('says a run asked from the app came from the phone', async () => {
    const id = await active(FORM);

    await http()
      .post(`/workflows/${id}/runs`)
      .set({ authorization: `Bearer ${token}`, 'x-install-id': 'phone-1' })
      .send({ inputs: { spec: 's' } })
      .expect(202);
    expect((await runs())[0]?.trigger).toMatchObject({ from: 'mobile' });
  });

  it('refuses inputs that do not fit with 400 and each field — S-78', async () => {
    const id = await active(FORM);

    const refused = await http()
      .post(`/workflows/${id}/runs`)
      .set({ authorization: `Bearer ${token}` })
      .send({ inputs: { spec: 3, other: 1 } })
      .expect(400);
    expect(refused.body.error).toMatchObject({
      code: 'INVALID_INPUT',
      details: [
        { field: 'spec', rule: 'text' },
        { field: 'other', rule: 'unknown' },
      ],
    });
  });

  it('refuses a workflow that is not on with 409 — S-79', async () => {
    const created = await http()
      .post('/workflows')
      .set({ authorization: `Bearer ${token}` })
      .send({ yaml: FORM })
      .expect(201);

    const refused = await http()
      .post(`/workflows/${created.body.id as string}/runs`)
      .set({ authorization: `Bearer ${token}` })
      .send({ inputs: { spec: 's' } })
      .expect(409);
    expect(refused.body.error.code).toBe('WORKFLOW_NOT_ACTIVE');
  });

  it('refuses past the rate with 429 and a wait — S-83', async () => {
    const id = await active(FORM);
    for (let run = 0; run < 3; run += 1) {
      await http()
        .post(`/workflows/${id}/runs`)
        .set({ authorization: `Bearer ${token}` })
        .send({ inputs: { spec: 's' } })
        .expect(202);
    }

    const refused = await http()
      .post(`/workflows/${id}/runs`)
      .set({ authorization: `Bearer ${token}` })
      .send({ inputs: { spec: 's' } })
      .expect(429);
    expect(refused.body.error).toMatchObject({
      code: 'RATE_LIMITED',
      params: { scope: 'workflowRuns' },
    });
    expect(refused.headers['retry-after']).toBe('60');
  });

  it('holds a manual run while the switch is on — S-86', async () => {
    const id = await active(FORM);
    await http()
      .put('/workflows/pause')
      .set({ authorization: `Bearer ${token}` })
      .send({ paused: true })
      .expect(200);

    const held = await http()
      .post(`/workflows/${id}/runs`)
      .set({ authorization: `Bearer ${token}` })
      .send({ inputs: { spec: 's' } })
      .expect(202);
    expect(held.body).toEqual({ runId: null, held: true });
    expect(await runs()).toEqual([]);
    const lifted = await http()
      .put('/workflows/pause')
      .set({ authorization: `Bearer ${token}` })
      .send({ paused: false })
      .expect(200);
    expect(lifted.body).toEqual({ paused: false, held: 0 });
    expect(await runs()).toHaveLength(1);
  });

  it('starts a run from a turn of a session in the folder, through the real bus — S-74', async () => {
    await active(ON_TURN);
    const bus = harness.app.get(EventEmitter2);
    const fact = (eventId: string, workspace: string, lastMessage: string): SessionFact => ({
      name: 'session.turnCompleted',
      eventId,
      at: new Date(),
      session: {
        id: 's1',
        userId: SUBJECT,
        workspace,
        engine: 'claude',
        conversation: null,
        origin: 'human',
        workflowRunId: null,
        item: null,
        depth: 0,
      },
      turn: {
        turnId: 't',
        outcome: 'completed',
        costUsd: null,
        durationMs: 1,
        structured: null,
        outputInvalid: false,
      },
      lastMessage,
    });

    bus.emit(
      'session.turnCompleted',
      fact('e1', '/srv/projects/app/web', 'implementação concluída'),
    );
    bus.emit('session.turnCompleted', fact('e2', '/srv/projects/other', 'implementação concluída'));
    bus.emit('session.turnCompleted', fact('e3', '/srv/projects/app', 'ainda não'));
    bus.emit(
      'session.turnCompleted',
      fact('e1', '/srv/projects/app/web', 'implementação concluída'),
    );

    const found = await waitFor('the run of the turn', runs, (rows) => rows.length >= 1);
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(await runs()).toHaveLength(1);
    expect(found[0]?.trigger).toMatchObject({
      on: 'session.turnCompleted',
      eventId: 'e1',
      data: { lastMessage: 'implementação concluída' },
    });
  });
});
