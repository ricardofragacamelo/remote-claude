import { sql } from 'drizzle-orm';
import type { TestingModuleBuilder } from '@nestjs/testing';
import request from 'supertest';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import { TriggerIndex, WORKFLOW_RUN_REPOSITORY } from '@application/workflow';
import type { StoredRun, WorkflowRunRepository } from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { scriptedSdk } from '../../fakes/agent-sdk/scripted-query';
import type { ScriptOptions } from '../../fakes/agent-sdk/scripted-query';
import { startPostgres } from '../containers/postgres';
import type { DisposablePostgres } from '../containers/postgres';
import { startIdentityServer } from '../identity/identity-server';
import type { IdentityServer } from '../identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../app/test-app';
import type { TestApp } from '../app/test-app';
import { waitFor } from '../app/wait-for';
import { truncated } from '../app/workflow-cleanup';

/** What a suite changes of the scripted SDK between its tests. */
export type MutableScript = { -readonly [K in keyof ScriptOptions]: ScriptOptions[K] };

/**
 * The real application over PostgreSQL, the identity server and the scripted SDK — what the suites of
 * plan 32, F5 drive their workflows through: the routes, the bus, the sessions and the box.
 */
export async function startWorkflowApp(
  environment: Readonly<Record<string, string>> = {},
  // More providers to replace — a clock a suite moves by hand (plan 37, F3).
  customise: (builder: TestingModuleBuilder) => TestingModuleBuilder = (builder) => builder,
) {
  const database: DisposablePostgres = await startPostgres();
  const identity: IdentityServer = await startIdentityServer();
  const allowlist = writeTestAllowlist([SUBJECT]);
  const script: MutableScript = { fixture: 'text-turn' };
  const sdk = scriptedSdk(script);
  const harness: TestApp = await startTestApp(
    database.url,
    identity,
    (builder) => customise(builder.overrideProvider(QUERY_FACTORY).useValue(sdk.createQuery)),
    allowlist,
    environment,
  );
  const token = await identity.accessToken({ subject: SUBJECT });

  const http = (): request.Agent => request(harness.app.getHttpServer());
  const auth = (extra: Record<string, string> = {}) => ({
    authorization: `Bearer ${token}`,
    ...extra,
  });
  const runs = () => harness.app.get<WorkflowRunRepository>(WORKFLOW_RUN_REPOSITORY);
  const read = async (runId: string) => (await runs().read(runId, null)) as StoredRun;
  const query = async <T extends Record<string, unknown>>(text: ReturnType<typeof sql>) =>
    (await harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db.execute<T>(text)).rows;

  /** A workflow of [text], saved and turned on. */
  async function activate(text: string): Promise<{ id: string; hash: string }> {
    const created = await http().post('/workflows').set(auth()).send({ yaml: text });
    if (created.status !== 201) {
      throw new Error(`the workflow was refused: ${JSON.stringify(created.body)}`);
    }
    const id = created.body.id as string;
    await http()
      .post(`/workflows/${id}/activation`)
      .set(auth())
      .send({ version: 1, contentHash: created.body.latest.head.contentHash })
      .expect(200);
    return { id, hash: created.body.latest.head.contentHash as string };
  }

  /** A run of [workflowId] started by hand. */
  async function runOf(workflowId: string, inputs: Record<string, unknown> = {}): Promise<string> {
    const run = await http()
      .post(`/workflows/${workflowId}/runs`)
      .set(auth())
      .send({ inputs })
      .expect(202);
    return run.body.runId as string;
  }

  /** A workflow of [text] turned on and run by hand. */
  async function start(text: string, inputs: Record<string, unknown> = {}): Promise<string> {
    return runOf((await activate(text)).id, inputs);
  }

  /** [runId] once [holds] says so — read again until then. */
  async function until(runId: string, holds: (run: StoredRun) => boolean, what: string) {
    await waitFor(`run ${runId}: ${what}`, () => read(runId), holds, 15_000);
    return read(runId);
  }

  const settled = (runId: string, status: string) =>
    until(runId, (run) => run.status === status, status);

  /** Every row of the workflows, the runs, the trail and the centre, gone between tests. */
  async function reset(): Promise<void> {
    await truncated(
      harness,
      sql`TRUNCATE TABLE "workflows", "workflow_runs", "workflow_settings", "audit_events", "notifications", "permission_requests", "permission_rules", "decisions" CASCADE`,
    );
    // The index of the active workflows lives in memory: emptied with the tables it reads.
    await harness.app.get(TriggerIndex).load();
    script.fixture = 'text-turn';
    delete script.structuredOutput;
    delete script.failWith;
  }

  async function stop(): Promise<void> {
    await harness.close();
    await identity.stop();
    await database.stop();
  }

  return {
    harness,
    identity,
    token,
    root: allowlist.root,
    script,
    record: sdk.record,
    http,
    auth,
    runs,
    read,
    query,
    activate,
    runOf,
    start,
    until,
    settled,
    reset,
    stop,
  };
}

export type WorkflowApp = Awaited<ReturnType<typeof startWorkflowApp>>;

/** A workflow of [steps], run by hand. */
export function workflowText(name: string, steps: string, head = ''): string {
  return `format: remote-claude/workflow@1\nname: ${name}\ntrigger: { on: manual }\n${head}\nsteps:\n${steps}\n`;
}
