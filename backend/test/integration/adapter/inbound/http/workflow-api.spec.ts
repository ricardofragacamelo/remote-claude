import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { workflowSource } from '../../../../support/builders/workflow.builder';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { truncated } from '../../../../support/app/workflow-cleanup';

/**
 * The definitions of the workflows against the real application — the guard, the pipes, the filter,
 * the interceptor — and a real PostgreSQL (plan 32, B-14).
 */
describe('the workflow routes', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let strangerToken: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    token = await identity.accessToken({ subject: SUBJECT });
    strangerToken = await identity.accessToken({ subject: 'auth|stranger' });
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

  async function created(yaml = workflowSource()): Promise<{ id: string; hash: string }> {
    const response = await http().post('/workflows').set(as(token)).send({ yaml }).expect(201);
    return {
      id: response.body.id as string,
      hash: response.body.latest.head.contentHash as string,
    };
  }

  it('creates version 1, inactive, and keeps its text byte for byte — S-46, S-08', async () => {
    const response = await http()
      .post('/workflows')
      .set(as(token))
      .send({ yaml: workflowSource() })
      .expect(201);

    expect(response.body).toMatchObject({
      name: 'Avisar',
      active: null,
      latest: {
        head: { number: 1, valid: true, origin: 'editor' },
        source: workflowSource(),
        check: { valid: true, errors: [] },
      },
      outline: { trigger: 'manual', inputs: [], steps: [{ name: 'tell', action: 'notify' }] },
    });
  });

  it('saves an invalid text, marked, and never with an outline — D-10', async () => {
    const yaml = workflowSource().replace('action: notify', 'action: notify\n    loud: true');
    const response = await http().post('/workflows').set(as(token)).send({ yaml }).expect(201);

    expect(response.body.latest.check).toMatchObject({
      valid: false,
      errors: [{ path: 'steps.tell.loud', line: 8, messageKey: 'workflow.error.unknownField' }],
    });
    expect(response.body.outline).toBeNull();
  });

  it('refuses a text that is no workflow at all with 422 and the reason — D-04', async () => {
    const response = await http()
      .post('/workflows')
      .set(as(token))
      .send({ yaml: 'name: a\nname: b' })
      .expect(422);
    expect(response.body.error).toMatchObject({
      code: 'WORKFLOW_IMPORT_UNSUPPORTED',
      params: { reason: 'notYaml' },
    });

    for (const [yaml, reason] of [
      ['format: remote-claude/workflow@9\nname: x', 'futureFormat'],
      ['name: x', 'unknownFormat'],
      ['format: remote-claude/workflow@1\nname: ""', 'notWorkflow'],
    ] as const) {
      const refused = await http().post('/workflows').set(as(token)).send({ yaml }).expect(422);
      expect(refused.body.error.params.reason).toBe(reason);
    }
  });

  it('lists the caller’s with the global switch, and none of anybody else’s — S-58, S-59', async () => {
    const { id } = await created();

    const list = await http().get('/workflows').set(as(token)).expect(200);
    expect(list.body).toEqual({
      items: [
        expect.objectContaining({
          id,
          name: 'Avisar',
          trigger: 'manual',
          latestVersion: 1,
          activeVersion: null,
          valid: true,
          activeValid: null,
          lastRun: null,
        }),
      ],
      paused: false,
      held: 0,
    });
    expect((await http().get('/workflows').set(as(strangerToken)).expect(200)).body.items).toEqual(
      [],
    );
    const foreign = await http().get(`/workflows/${id}`).set(as(strangerToken)).expect(404);
    expect(foreign.body.error.code).toBe('WORKFLOW_NOT_FOUND');
  });

  it('saves the next version with If-Match, and the same text writes none — S-47, S-48', async () => {
    const { id } = await created();

    const saved = await http()
      .put(`/workflows/${id}`)
      .set(as(token))
      .set('if-match', '"1"')
      .send({ yaml: workflowSource('dois') })
      .expect(200);
    expect(saved.body.latest.head.number).toBe(2);
    const same = await http()
      .put(`/workflows/${id}`)
      .set(as(token))
      .set('if-match', '2')
      .send({ yaml: workflowSource('dois') })
      .expect(200);
    expect(same.body.latest.head.number).toBe(2);
    const versions = await http().get(`/workflows/${id}/versions`).set(as(token)).expect(200);
    expect(versions.body.items.map((item: { number: number }) => item.number)).toEqual([2, 1]);
    const first = await http().get(`/workflows/${id}/versions/1`).set(as(token)).expect(200);
    expect(first.body.source).toBe(workflowSource());
    await http().get(`/workflows/${id}/versions/7`).set(as(token)).expect(404);
  });

  it('refuses a stale If-Match with 412, the latest version and the diff — S-49', async () => {
    const { id } = await created();
    await http()
      .put(`/workflows/${id}`)
      .set(as(token))
      .set('if-match', '1')
      .send({ yaml: workflowSource('dois') })
      .expect(200);

    const stale = await http()
      .put(`/workflows/${id}`)
      .set(as(token))
      .set('if-match', '1')
      .send({ yaml: workflowSource('três') })
      .expect(412);
    expect(stale.body.error).toMatchObject({
      code: 'WORKFLOW_CHANGED',
      params: { currentVersion: 2 },
    });
    expect(stale.body.error.params.diff).toContain('-     message: "dois"');
    expect(stale.body.error.params.diff).toContain('+     message: "três"');
  });

  it('refuses a save with no If-Match with 428, and a broken one with 400 — S-51', async () => {
    const { id } = await created();

    expect(
      (
        await http()
          .put(`/workflows/${id}`)
          .set(as(token))
          .send({ yaml: workflowSource('x') })
          .expect(428)
      ).body.error.code,
    ).toBe('PRECONDITION_REQUIRED');
    await http()
      .put(`/workflows/${id}`)
      .set(as(token))
      .set('if-match', 'abc')
      .send({ yaml: workflowSource('x') })
      .expect(400);
  });

  it('activates the version whose hash was reviewed, in the history — S-60', async () => {
    const { id, hash } = await created();

    const active = await http()
      .post(`/workflows/${id}/activation`)
      .set(as(token))
      .send({ version: 1, contentHash: hash })
      .expect(200);
    expect(active.body.active).toMatchObject({
      version: 1,
      contentHash: hash,
      activatedBy: SUBJECT,
    });
    await http()
      .post(`/workflows/${id}/activation`)
      .set(as(token))
      .send({ version: 1, contentHash: hash })
      .expect(200);
    expect((await http().get('/workflows').set(as(token))).body.items[0]).toMatchObject({
      activeVersion: 1,
      activeValid: true,
    });
  });

  it('refuses a hash that is not the version’s with 409 — S-61', async () => {
    const { id } = await created();

    const stale = await http()
      .post(`/workflows/${id}/activation`)
      .set(as(token))
      .send({ version: 1, contentHash: 'sha256:other' })
      .expect(409);
    expect(stale.body.error.code).toBe('WORKFLOW_ACTIVATION_STALE');
  });

  it('refuses to activate an invalid version with 409 — S-62', async () => {
    const response = await http()
      .post('/workflows')
      .set(as(token))
      .send({ yaml: `${workflowSource()}  loose: { action: wait, for: 5x }\n` })
      .expect(201);

    const refused = await http()
      .post(`/workflows/${response.body.id as string}/activation`)
      .set(as(token))
      .send({ version: 1, contentHash: response.body.latest.head.contentHash })
      .expect(409);
    expect(refused.body.error).toMatchObject({ code: 'WORKFLOW_INVALID', params: { version: 1 } });
  });

  it('keeps the active version when a new one is saved — S-63', async () => {
    const { id, hash } = await created();
    await http()
      .post(`/workflows/${id}/activation`)
      .set(as(token))
      .send({ version: 1, contentHash: hash })
      .expect(200);

    const saved = await http()
      .put(`/workflows/${id}`)
      .set(as(token))
      .set('if-match', '1')
      .send({ yaml: workflowSource('dois') })
      .expect(200);
    expect(saved.body).toMatchObject({ active: { version: 1 }, latest: { head: { number: 2 } } });
  });

  it('deactivates twice with 204, writing the history once — S-64', async () => {
    const { id, hash } = await created();
    await http()
      .post(`/workflows/${id}/activation`)
      .set(as(token))
      .send({ version: 1, contentHash: hash })
      .expect(200);

    await http().delete(`/workflows/${id}/activation`).set(as(token)).expect(204);
    await http().delete(`/workflows/${id}/activation`).set(as(token)).expect(204);
    const db = harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;
    const rows = await db.execute(
      sql`SELECT count(*)::int AS n FROM workflow_activations WHERE deactivated_at IS NOT NULL`,
    );
    expect(rows.rows[0]).toEqual({ n: 1 });
    expect((await http().get(`/workflows/${id}`).set(as(token))).body.active).toBeNull();
  });

  it('turns the global switch on and off, the same twice — S-65', async () => {
    expect(
      (await http().put('/workflows/pause').set(as(token)).send({ paused: true }).expect(200)).body,
    ).toEqual({ paused: true, held: 0 });
    await http().put('/workflows/pause').set(as(token)).send({ paused: true }).expect(200);
    expect((await http().get('/workflows').set(as(token))).body.paused).toBe(true);
    expect((await http().get('/workflows').set(as(strangerToken))).body.paused).toBe(false);
    await http().put('/workflows/pause').set(as(token)).send({ paused: false }).expect(200);
    expect((await http().get('/workflows').set(as(token))).body.paused).toBe(false);
  });

  it('validates a text without writing anything — S-66', async () => {
    const response = await http()
      .post('/workflows/validate')
      .set(as(token))
      .send({ yaml: workflowSource() })
      .expect(200);

    expect(response.body).toMatchObject({
      valid: true,
      errors: [],
      warnings: [],
      outline: { trigger: 'manual' },
    });
    expect((await http().get('/workflows').set(as(token))).body.items).toEqual([]);
    const broken = await http()
      .post('/workflows/validate')
      .set(as(token))
      .send({ yaml: 'a: [' })
      .expect(200);
    expect(broken.body).toMatchObject({
      valid: false,
      outline: null,
      errors: [{ messageKey: 'workflow.error.notYaml' }],
    });
  });

  it('restores an old version as the next one, and deletes a workflow', async () => {
    const { id } = await created();
    await http()
      .put(`/workflows/${id}`)
      .set(as(token))
      .set('if-match', '1')
      .send({ yaml: workflowSource('dois') })
      .expect(200);

    const restored = await http()
      .post(`/workflows/${id}/versions/1/restore`)
      .set(as(token))
      .expect(200);
    expect(restored.body.latest).toMatchObject({
      head: { number: 3, origin: 'restore' },
      source: workflowSource(),
    });
    await http().delete(`/workflows/${id}`).set(as(token)).expect(204);
    await http().get(`/workflows/${id}`).set(as(token)).expect(404);
  });

  it('refuses a malformed body and a malformed id with 400', async () => {
    await http().post('/workflows').set(as(token)).send({ text: 'x' }).expect(400);
    await http().get('/workflows/not-an-id!').set(as(token)).expect(400);
    await http()
      .post('/workflows/abc/activation')
      .set(as(token))
      .send({ version: 0, contentHash: 'h' })
      .expect(400);
    await http().get('/workflows').expect(401);
  });
});
