import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { workflowSource } from '../../../../support/builders/workflow.builder';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { truncated } from '../../../../support/app/workflow-cleanup';

/** A text of [steps] notices one after the other, each named `n<i>`. */
function chain(steps: number, name = 'Chain'): string {
  const body = Array.from(
    { length: steps },
    (_, index) => `  n${String(index)}: { action: notify, message: m }`,
  );
  return `format: remote-claude/workflow@1\nname: ${name}\ntrigger: { on: manual }\nsteps:\n${body.join('\n')}\n`;
}

/**
 * The graph of a workflow on the routes of plan 32 and the catalogue of actions, against the real
 * application and a real PostgreSQL (plan 36, B-06, B-07).
 */
describe('the graph and the catalogue routes', () => {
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

  it('brings the graph on reading, validating and on an older version — S-25', async () => {
    const created = await http()
      .post('/workflows')
      .set(as(token))
      .send({ yaml: workflowSource() })
      .expect(201);
    const id = created.body.id as string;
    await http()
      .put(`/workflows/${id}`)
      .set(as(token))
      .set('if-match', '"1"')
      .send({ yaml: chain(2, 'Avisar') })
      .expect(200);

    const read = await http().get(`/workflows/${id}`).set(as(token)).expect(200);
    expect(read.body.latest.graph.nodes.map((node: { id: string }) => node.id)).toEqual([
      '$trigger',
      'n0',
      'n1',
      '$end',
    ]);
    expect(read.body.latest.graph.nodes[1]).toMatchObject({
      kind: 'notify',
      lines: { start: 5, end: 5 },
      position: { source: 'auto' },
    });

    const old = await http().get(`/workflows/${id}/versions/1`).set(as(token)).expect(200);
    expect(old.body.graph.nodes.map((node: { id: string }) => node.id)).toEqual([
      '$trigger',
      'tell',
      '$end',
    ]);

    const checked = await http()
      .post('/workflows/validate')
      .set(as(token))
      .send({
        yaml: `${chain(1).replace('message: m }', 'message: m, next: end }')}  orphan: { action: notify, message: m }\n`,
      })
      .expect(200);
    expect(checked.body.valid).toBe(false);
    expect(
      checked.body.graph.nodes.find((node: { id: string }) => node.id === 'orphan'),
    ).toMatchObject({
      unreachable: true,
      errors: [expect.objectContaining({ messageKey: 'workflow.error.unreachable' })],
    });

    const unread = await http()
      .post('/workflows/validate')
      .set(as(token))
      .send({ yaml: 'format: remote-claude/workflow@1\nname: x\nsteps:\n  a: [' })
      .expect(200);
    expect(unread.body.graph).toBeNull();
  });

  it('draws a text with schema errors by its sketch, with the certain fixes — plan 39, S-26', async () => {
    const checked = await http()
      .post('/workflows/validate')
      .set(as(token))
      .send({ yaml: chain(1).replace('message: m }', 'colour: red }') })
      .expect(200);

    expect(checked.body.valid).toBe(false);
    expect(checked.body.graph.sketch).toBe(true);
    const node = (checked.body.graph.nodes as { id: string; errors: unknown[] }[]).find(
      (entry) => entry.id === 'n0',
    );
    expect(node?.errors).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          messageKey: 'workflow.error.missingField',
          fix: {
            kind: 'addField',
            path: 'steps.n0',
            field: 'message',
            value: '"Something to tell."',
          },
        }),
        expect.objectContaining({
          messageKey: 'workflow.error.unknownField',
          fix: { kind: 'removeField', path: 'steps.n0', field: 'colour', value: null },
        }),
      ]),
    );
  });

  it('answers ten validations at once without mixing their graphs — S-26', async () => {
    const answers = await Promise.all(
      Array.from({ length: 10 }, (_, index) =>
        http()
          .post('/workflows/validate')
          .set(as(token))
          .send({ yaml: chain(index + 1) }),
      ),
    );

    answers.forEach((answer, index) => {
      expect(answer.status).toBe(200);
      const steps = (answer.body.graph.nodes as { id: string }[]).filter(
        (node) => !node.id.startsWith('$'),
      );
      expect(steps.map((node) => node.id)).toEqual(
        Array.from({ length: index + 1 }, (_, at) => `n${String(at)}`),
      );
    });
  });

  it('serves the catalogue of actions — S-27', async () => {
    const response = await http().get('/workflow-actions').set(as(token)).expect(200);
    const start = (response.body.actions as { action: string }[]).find(
      (entry) => entry.action === 'session.start',
    );

    expect(start).toMatchObject({
      node: 'session',
      container: false,
      available: true,
      labelKey: 'workflowAction.sessionStart.label',
      fields: expect.arrayContaining([
        expect.objectContaining({ name: 'prompt', type: 'longTemplate', required: true }),
        expect.objectContaining({ name: 'model', type: 'model' }),
        expect.objectContaining({ name: 'effort', type: 'effort' }),
      ]),
      // The body a new step is born with, valid (plan 39, S-29).
      starter: expect.stringContaining('permissions: ask-human'),
    });
    for (const entry of response.body.actions as { action: string; starter: unknown }[]) {
      expect(typeof entry.starter, entry.action).toBe('string');
    }
    // The top of a text, for the mode Configuration (plan 40, B-14).
    expect(response.body.top).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ name: 'name', labelKey: 'workflowField.name.label' }),
      ]),
    );
  });

  it('refuses the catalogue without a session — S-30', async () => {
    const response = await http().get('/workflow-actions').expect(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });

  it('serves the ready-made patterns of the palette — plan 40, S-18', async () => {
    const response = await http().get('/workflow-patterns').set(as(token)).expect(200);
    const patterns = response.body.patterns as { id: string; titleKey: string; yaml: string }[];

    expect(patterns.map((pattern) => pattern.id)).toEqual([
      'verifyUntilGreen',
      'decideEachBatch',
      'decideAndTell',
      'retryWithCeiling',
    ]);
    expect(patterns[0]).toMatchObject({
      category: 'agent',
      titleKey: 'workflowPattern.verifyUntilGreen.title',
      yaml: expect.stringContaining('action: repeat'),
    });
  });

  it('refuses the patterns without a session — plan 40, S-19', async () => {
    const response = await http().get('/workflow-patterns').expect(401);
    expect(response.body.error.code).toBe('UNAUTHENTICATED');
  });
});
