import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import request from 'supertest';

import { WORKFLOW_TEST_CASES } from '@application/workflow';
import type { WorkflowTestCaseStore } from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { truncated } from '../../../../support/app/workflow-cleanup';

/** A check whose verdict decides the way, a fix on failure, and a report. */
const FLOW = `format: remote-claude/workflow@1
name: Flow
trigger: { on: manual }
inputs:
  repo: { type: text, label: Repository, example: acme }
steps:
  check:
    action: notify
    message: 'Checking {{ inputs.repo }}'
    onError: { goto: fix }
  decide:
    action: notify
    message: d
    next:
      - when: { steps.check.output.passed: { equals: true } }
        goto: report
      - goto: fix
  fix: { action: notify, message: fix, next: report }
  report: { action: notify, message: 'done', next: end }
`;

/** The data, the test and the cases of a workflow, against the real application (plan 42, F1). */
describe('the data scope, the test from a step and the test cases', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let token: string;
  let other: string;

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    harness = await startTestApp(database.url, identity);
    token = await identity.accessToken({ subject: SUBJECT });
    other = await identity.accessToken({ subject: 'auth|other' });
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
  const db = () => harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;

  async function created(yaml = FLOW, bearer = token): Promise<string> {
    const response = await http().post('/workflows').set(as(bearer)).send({ yaml }).expect(201);
    return response.body.id as string;
  }

  describe('POST /workflows/scope — B-04', () => {
    it('answers what a step may read, and logs the step and the count, never the text — S-23, S-30', async () => {
      harness.log.lines.length = 0;
      const response = await http()
        .post('/workflows/scope')
        .set(as(token))
        .send({ yaml: FLOW, step: 'decide' })
        .expect(200);

      expect(response.body.step).toBe('decide');
      expect(response.body.sketch).toBe(false);
      const items = response.body.items as { expression: string; group: string }[];
      expect(items.filter((item) => item.group === 'steps').map((item) => item.expression)).toEqual(
        ['steps.check.status'],
      );
      expect(items[0]).toMatchObject({ expression: 'inputs.repo', example: '"acme"' });
      const logged = harness.log.withOp('workflow.scope');
      expect(logged[0]).toMatchObject({ step: 'decide', count: items.length });
      expect(JSON.stringify(harness.log.lines)).not.toContain('Checking');
    });

    it('reads a text that fails the schema by its sketch — S-27', async () => {
      const broken = FLOW.replace(
        '  fix: { action: notify, message: fix, next: report }',
        '  fix: { action: session.start, next: report }',
      );
      const response = await http()
        .post('/workflows/scope')
        .set(as(token))
        .send({ yaml: broken, step: 'report' })
        .expect(200);

      expect(response.body.sketch).toBe(true);
      expect(response.body.items.length).toBeGreaterThan(0);
    });

    it('refuses a step the text does not have, and a text that is no YAML — S-28, S-29', async () => {
      const unknown = await http()
        .post('/workflows/scope')
        .set(as(token))
        .send({ yaml: FLOW, step: 'ghost' })
        .expect(422);
      expect(unknown.body.error).toMatchObject({
        code: 'WORKFLOW_SCOPE_UNKNOWN_STEP',
        messageKey: 'workflow.error.scopeUnknownStep',
        params: { step: 'ghost' },
      });

      const notYaml = await http()
        .post('/workflows/scope')
        .set(as(token))
        .send({ yaml: 'steps: [unclosed', step: null })
        .expect(422);
      expect(notYaml.body.error).toMatchObject({ code: 'WORKFLOW_YAML_INVALID' });
      expect(notYaml.body.error.params.line).toBeGreaterThan(0);

      await http()
        .post('/workflows/scope')
        .set(as(token))
        .send({ yaml: 'just: a map', step: null })
        .expect(422);
      await http().post('/workflows/scope').set(as(token)).send({ yaml: FLOW }).expect(400);
      await http().post('/workflows/scope').send({ yaml: FLOW, step: null }).expect(401);
    });
  });

  describe('the dry-run from a step and with failures — B-03', () => {
    it('begins at a step, fails another down its way of error, and creates nothing — S-09, S-15, S-22', async () => {
      const id = await created();
      const response = await http()
        .post(`/workflows/${id}/dry-run`)
        .set(as(token))
        .send({ yaml: FLOW, from: 'check', failures: ['check'] })
        .expect(200);

      expect(response.body.path.map((step: { step: string }) => step.step)).toEqual([
        'check',
        'fix',
        'report',
      ]);
      expect(response.body.path[0]).toMatchObject({ simulated: true, remediation: null });
      expect(response.body.path[1]).toMatchObject({ simulated: false });
      const runs = await db().execute<{ n: number }>(
        sql`SELECT count(*)::int AS n FROM workflow_runs`,
      );
      expect(runs.rows[0]?.n).toBe(0);
    });

    it('takes a value for a reference no example gives — S-13', async () => {
      const id = await created();
      const asked = await http()
        .post(`/workflows/${id}/dry-run`)
        .set(as(token))
        .send({ from: 'decide' })
        .expect(200);
      expect(asked.body.pending).toMatchObject({
        kind: 'branch',
        missing: ['steps.check.output.passed'],
      });

      const answered = await http()
        .post(`/workflows/${id}/dry-run`)
        .set(as(token))
        .send({ from: 'decide', choices: [{ key: 'steps.check.output.passed', value: 'true' }] })
        .expect(200);
      expect(answered.body.path.map((step: { step: string }) => step.step)).toEqual([
        'decide',
        'report',
      ]);
    });

    it('refuses an unknown step, more than 20 failures, and a choice with both answers — S-05, S-14, S-20', async () => {
      const id = await created();
      const unknown = await http()
        .post(`/workflows/${id}/dry-run`)
        .set(as(token))
        .send({ from: 'ghost' })
        .expect(422);
      expect(unknown.body.error).toMatchObject({
        code: 'WORKFLOW_DRY_RUN_UNKNOWN_STEP',
        params: { step: 'ghost' },
      });
      await http()
        .post(`/workflows/${id}/dry-run`)
        .set(as(token))
        .send({ failures: ['nobody'] })
        .expect(422);

      const twenty = Array.from({ length: 20 }, () => 'check');
      await http()
        .post(`/workflows/${id}/dry-run`)
        .set(as(token))
        .send({ failures: twenty })
        .expect(200);
      const many = await http()
        .post(`/workflows/${id}/dry-run`)
        .set(as(token))
        .send({ failures: [...twenty, 'check'] })
        .expect(400);
      expect(many.body.error.code).toBe('INVALID_INPUT');
      await http()
        .post(`/workflows/${id}/dry-run`)
        .set(as(token))
        .send({ choices: [{ key: 'k', branch: 0, value: 'x' }] })
        .expect(400);
    });
  });

  describe('the test cases — B-05', () => {
    const CASE = {
      name: 'happy',
      inputs: { repo: 'acme' },
      choices: [{ key: 'steps.check.output.passed', value: 'true' }],
      failures: [],
      from: null,
      expectedPath: ['check', 'decide', 'report'],
    };

    it('creates, reads, renames and deletes a case of the owner only — S-31, S-32', async () => {
      const id = await created();
      const made = await http()
        .post(`/workflows/${id}/test-cases`)
        .set(as(token))
        .send(CASE)
        .expect(201);
      expect(made.body).toMatchObject({ ...CASE, id: expect.any(String) });

      const listed = await http().get(`/workflows/${id}/test-cases`).set(as(token)).expect(200);
      expect(listed.body).toEqual({ cases: [made.body], limit: 50 });

      const renamed = await http()
        .patch(`/workflows/${id}/test-cases/${String(made.body.id)}`)
        .set(as(token))
        .send({ ...CASE, name: 'sunny' })
        .expect(200);
      expect(renamed.body.name).toBe('sunny');

      const theirs = await http().get(`/workflows/${id}/test-cases`).set(as(other)).expect(404);
      expect(theirs.body.error.code).toBe('WORKFLOW_NOT_FOUND');
      const missing = await http()
        .patch(`/workflows/${id}/test-cases/nope`)
        .set(as(token))
        .send(CASE)
        .expect(404);
      expect(missing.body.error.code).toBe('WORKFLOW_TEST_CASE_NOT_FOUND');

      await http()
        .delete(`/workflows/${id}/test-cases/${String(made.body.id)}`)
        .set(as(token))
        .expect(204);
      const gone = await http()
        .delete(`/workflows/${id}/test-cases/${String(made.body.id)}`)
        .set(as(token))
        .expect(404);
      expect(gone.body.error.code).toBe('WORKFLOW_TEST_CASE_NOT_FOUND');
    });

    it('refuses a name taken in the same workflow, and takes it in another — S-33', async () => {
      const id = await created();
      const second = await created(FLOW.replace('name: Flow', 'name: Other'));
      await http().post(`/workflows/${id}/test-cases`).set(as(token)).send(CASE).expect(201);
      const taken = await http()
        .post(`/workflows/${id}/test-cases`)
        .set(as(token))
        .send(CASE)
        .expect(409);
      expect(taken.body.error).toMatchObject({
        code: 'WORKFLOW_TEST_CASE_NAME_TAKEN',
        params: { name: 'happy' },
      });
      await http().post(`/workflows/${second}/test-cases`).set(as(token)).send(CASE).expect(201);

      const sunny = await http()
        .post(`/workflows/${id}/test-cases`)
        .set(as(token))
        .send({ ...CASE, name: 'sunny' })
        .expect(201);
      const renamed = await http()
        .patch(`/workflows/${id}/test-cases/${String(sunny.body.id)}`)
        .set(as(token))
        .send(CASE)
        .expect(409);
      expect(renamed.body.error.code).toBe('WORKFLOW_TEST_CASE_NAME_TAKEN');
    });

    it('takes the 50th case and refuses the 51st — S-34', async () => {
      const id = await created();
      for (let index = 1; index <= 50; index += 1) {
        await http()
          .post(`/workflows/${id}/test-cases`)
          .set(as(token))
          .send({ ...CASE, name: `case ${String(index)}` })
          .expect(201);
      }
      const over = await http()
        .post(`/workflows/${id}/test-cases`)
        .set(as(token))
        .send({ ...CASE, name: 'case 51' })
        .expect(409);
      expect(over.body.error).toMatchObject({
        code: 'WORKFLOW_TEST_CASES_LIMIT',
        params: { limit: 50 },
      });
    });

    it('lets one of two tabs creating the same name at once pass — S-39', async () => {
      const id = await created();
      const [first, second] = await Promise.all([
        http().post(`/workflows/${id}/test-cases`).set(as(token)).send(CASE),
        http().post(`/workflows/${id}/test-cases`).set(as(token)).send(CASE),
      ]);

      expect([first.status, second.status].sort()).toEqual([201, 409]);
    });

    it('runs every case: passed, diverged, a question and an error, the same twice — S-35…S-38', async () => {
      const id = await created();
      const post = (body: object) =>
        http().post(`/workflows/${id}/test-cases`).set(as(token)).send(body).expect(201);
      await post(CASE);
      await post({
        ...CASE,
        name: 'unhappy',
        expectedPath: ['check', 'decide', 'report'],
        choices: [{ key: 'steps.check.output.passed', value: 'false' }],
      });
      await post({ ...CASE, name: 'open', choices: [], expectedPath: null });
      await post({
        ...CASE,
        name: 'no way',
        choices: [{ key: 'steps.check.output.passed', value: 'true' }],
        expectedPath: null,
      });
      await post({ ...CASE, name: 'stale', from: 'gone', expectedPath: null });

      const run = () =>
        http()
          .post(`/workflows/${id}/test-cases/run`)
          .set(as(token))
          .send({ yaml: FLOW })
          .expect(200);
      const first = await run();
      const byName = Object.fromEntries(
        (first.body.results as { name: string }[]).map((result) => [result.name, result]),
      );

      expect(byName['happy']).toMatchObject({ outcome: 'passed', divergence: null });
      expect(byName['unhappy']).toMatchObject({
        outcome: 'diverged',
        path: ['check', 'decide', 'fix', 'report'],
        divergence: { index: 2, expected: 'report', actual: 'fix' },
      });
      expect(byName['open']).toMatchObject({ outcome: 'needsValue' });
      expect(byName['no way']).toMatchObject({ outcome: 'passed' });
      expect(byName['stale']).toMatchObject({
        outcome: 'error',
        messageKey: 'workflow.error.dryRunUnknownStep',
        params: { step: 'gone' },
      });
      expect((await run()).body).toEqual(first.body);

      const invalid = await http()
        .post(`/workflows/${id}/test-cases/run`)
        .set(as(token))
        .send({ yaml: 'not: a workflow' })
        .expect(409);
      expect(invalid.body.error.code).toBe('WORKFLOW_INVALID');
    });

    it('carries the cases out with the file and back in, a name that collides suffixed — S-40, S-140', async () => {
      const id = await created();
      await http().post(`/workflows/${id}/test-cases`).set(as(token)).send(CASE).expect(201);

      const exported = await http().get(`/workflows/${id}/export`).set(as(token)).expect(200);
      const text = exported.text;
      expect(text).toContain('testCases:');
      expect(text).toContain('name: happy');

      const into = await http()
        .post('/workflows/import')
        .set(as(token))
        .send({ yaml: text, fileName: 'flow.yaml', targets: { 'flow.yaml': id } })
        .expect(201);
      expect(into.body.imported[0]).toMatchObject({ workflowId: id });
      const cases = await http().get(`/workflows/${id}/test-cases`).set(as(token)).expect(200);
      expect(cases.body.cases.map((each: { name: string }) => each.name)).toEqual([
        'happy',
        'happy (2)',
      ]);
      const version = await http().get(`/workflows/${id}`).set(as(token)).expect(200);
      const latest = await http()
        .get(`/workflows/${id}/versions/${String(version.body.latest.head.number)}`)
        .set(as(token))
        .expect(200);
      expect(latest.body.source).not.toContain('testCases');

      const plain = await http()
        .post('/workflows/import')
        .set(as(token))
        .send({ yaml: FLOW.replace('name: Flow', 'name: Plain'), fileName: 'plain.yaml' })
        .expect(201);
      const none = await http()
        .get(`/workflows/${String(plain.body.imported[0].workflowId)}/test-cases`)
        .set(as(token))
        .expect(200);
      expect(none.body.cases).toEqual([]);
    });
  });

  describe('the store of the test cases', () => {
    it('lets an error that is no taken name go through, on a create and on a change', async () => {
      const store = harness.app.get<WorkflowTestCaseStore>(WORKFLOW_TEST_CASES);
      const at = new Date();
      const fields = {
        name: 'x',
        inputs: {},
        choices: [],
        failures: [],
        from: null,
        expectedPath: null,
      };

      await expect(
        store.create(
          {
            ...fields,
            id: 'orphan',
            workflowId: 'nowhere',
            userId: SUBJECT,
            createdAt: at,
            updatedAt: at,
          },
          50,
        ),
      ).rejects.toThrow();
      const id = await created();
      const kept = await store.create(
        { ...fields, id: 'kept', workflowId: id, userId: SUBJECT, createdAt: at, updatedAt: at },
        50,
      );
      expect(kept.kind).toBe('written');
      await expect(
        store.change(id, 'kept', { ...fields, name: 'y'.repeat(81) }, at),
      ).rejects.toThrow();
    });
  });

  describe('the warnings of good practice — B-06', () => {
    it('warns without changing valid, and activates with warnings — S-44', async () => {
      const looped = `format: remote-claude/workflow@1
name: Loop
trigger: { on: manual }
steps:
  again:
    action: repeat
    until: { iteration: { greaterThan: 2 } }
    steps:
      work: { action: notify, message: w }
`;
      const check = await http()
        .post('/workflows/validate')
        .set(as(token))
        .send({ yaml: looped })
        .expect(200);
      expect(check.body.valid).toBe(true);
      expect(check.body.warnings).toEqual([
        expect.objectContaining({
          messageKey: 'workflow.warning.loopUnbounded',
          fix: { kind: 'addField', path: 'steps.again', field: 'maxIterations', value: '10' },
        }),
      ]);

      const id = await created(looped);
      const detail = await http().get(`/workflows/${id}`).set(as(token)).expect(200);
      await http()
        .post(`/workflows/${id}/activation`)
        .set(as(token))
        .send({ version: 1, contentHash: detail.body.latest.head.contentHash })
        .expect(200);
    });
  });
});
