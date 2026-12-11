import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleWorkflowRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow.repository';
import { DrizzleWorkflowRunRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow-run.repository';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import {
  WORKFLOW_NOW,
  WORKFLOW_OWNER,
  WORKFLOW_STRANGER,
  aRun,
  aVersion,
  anId,
  workflowSource,
} from '../../../../../support/builders/workflow.builder';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';

/**
 * `workflows` and `workflow_versions` against a real PostgreSQL (plan 32, B-12): versions never
 * change, saving writes the next one, the same text writes none, and two saves of one version race
 * with one winner.
 */
describe('DrizzleWorkflowRepository', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let repository: DrizzleWorkflowRepository;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    repository = new DrizzleWorkflowRepository(aPersistenceContext(connection.db));
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  async function created(source = workflowSource()) {
    return repository.create(
      { id: anId(), userId: WORKFLOW_OWNER, name: 'Avisar' },
      aVersion(source),
    );
  }

  it('writes version 1, inactive, with the text, the hash, the structure and the origin — S-46', async () => {
    const workflow = await created();

    expect(workflow).toMatchObject({ userId: WORKFLOW_OWNER, name: 'Avisar', active: null });
    expect(workflow.latest).toMatchObject({
      number: 1,
      source: workflowSource(),
      valid: true,
      origin: 'editor',
      parsed: { name: 'Avisar' },
      workflowId: workflow.id,
    });
    expect(workflow.latest.contentHash).toMatch(/^sha256:[0-9a-f]{64}$/);
  });

  it('keeps the text byte for byte, comments and blank lines included — S-08', async () => {
    const text = `${workflowSource('x')}\n\n# fim\n`;
    const workflow = await created(text);

    expect((await repository.version(workflow.id, 1))?.source).toBe(text);
  });

  it('writes a different text as version 2, and leaves version 1 as it was — S-47', async () => {
    const workflow = await created();
    const outcome = await repository.saveVersion(
      workflow.id,
      1,
      'Avisar de novo',
      aVersion(workflowSource('dois')),
    );

    expect(outcome).toMatchObject({
      kind: 'created',
      workflow: { name: 'Avisar de novo', latest: { number: 2 } },
    });
    expect((await repository.version(workflow.id, 1))?.source).toBe(workflowSource());
    expect((await repository.versions(workflow.id)).map((version) => version.number)).toEqual([
      2, 1,
    ]);
  });

  it('writes nothing for the text of the latest version — S-48', async () => {
    const workflow = await created();
    const outcome = await repository.saveVersion(
      workflow.id,
      1,
      'Avisar',
      aVersion(workflowSource()),
    );

    expect(outcome).toMatchObject({ kind: 'unchanged', workflow: { latest: { number: 1 } } });
    expect(await repository.versions(workflow.id)).toHaveLength(1);
  });

  it('answers stale when another version was saved after the one read — S-49', async () => {
    const workflow = await created();
    await repository.saveVersion(workflow.id, 1, 'Avisar', aVersion(workflowSource('dois')));

    expect(
      await repository.saveVersion(workflow.id, 1, 'Avisar', aVersion(workflowSource('três'))),
    ).toMatchObject({
      kind: 'stale',
      current: { number: 2, source: workflowSource('dois') },
    });
  });

  it('lets one of two saves of the same version win, never two versions 2 — S-50', async () => {
    const workflow = await created();
    const outcomes = await Promise.all([
      repository.saveVersion(workflow.id, 1, 'Avisar', aVersion(workflowSource('a'))),
      repository.saveVersion(workflow.id, 1, 'Avisar', aVersion(workflowSource('b'))),
    ]);

    expect(outcomes.map((outcome) => outcome.kind).sort()).toEqual(['created', 'stale']);
    expect((await repository.versions(workflow.id)).map((version) => version.number)).toEqual([
      2, 1,
    ]);
  });

  it('activates, replaces and deactivates, keeping the history', async () => {
    const workflow = await created();
    expect((await repository.find(workflow.id, WORKFLOW_OWNER))?.lastActivation).toBeNull();
    await repository.saveVersion(workflow.id, 1, 'Avisar', aVersion(workflowSource('dois')));
    await repository.activate(workflow.id, {
      id: anId(),
      version: 1,
      contentHash: 'h1',
      activatedAt: WORKFLOW_NOW,
      activatedBy: WORKFLOW_OWNER,
    });
    await repository.activate(workflow.id, {
      id: anId(),
      version: 2,
      contentHash: 'h2',
      activatedAt: WORKFLOW_NOW,
      activatedBy: WORKFLOW_OWNER,
    });

    expect((await repository.find(workflow.id, WORKFLOW_OWNER))?.active).toMatchObject({
      version: 2,
      contentHash: 'h2',
    });
    expect(
      await repository.deactivate(workflow.id, WORKFLOW_NOW, WORKFLOW_OWNER, 'deactivated'),
    ).toBe(true);
    expect(
      await repository.deactivate(workflow.id, WORKFLOW_NOW, WORKFLOW_OWNER, 'deactivated'),
    ).toBe(false);
    const off = await repository.find(workflow.id, WORKFLOW_OWNER);
    expect(off?.active).toBeNull();
    // What may be turned on again without a review: the version last on (D-34, D-68).
    expect(off?.lastActivation).toMatchObject({ version: 2, contentHash: 'h2' });
    const rows = await connection.pool.query(
      `SELECT version, reason FROM workflow_activations WHERE workflow_id = $1 ORDER BY version`,
      [workflow.id],
    );
    expect(rows.rows).toEqual([
      { version: 1, reason: 'replaced' },
      { version: 2, reason: 'deactivated' },
    ]);
  });

  it('finds only the owner’s, and lists them with the active version and the last run', async () => {
    const workflow = await created();
    await repository.activate(workflow.id, {
      id: anId(),
      version: 1,
      contentHash: 'h',
      activatedAt: WORKFLOW_NOW,
      activatedBy: WORKFLOW_OWNER,
    });
    const runs = new DrizzleWorkflowRunRepository(aPersistenceContext(connection.db));
    const run = aRun(workflow.id, workflow.latest.id);
    await runs.create(run, null);

    expect(await repository.find(workflow.id, WORKFLOW_STRANGER)).toBeNull();
    expect(await repository.list(WORKFLOW_STRANGER)).toEqual([]);
    const listed = (await repository.list(WORKFLOW_OWNER)).find((item) => item.id === workflow.id);
    expect(listed).toMatchObject({
      active: { number: 1 },
      latest: { number: 1 },
      lastRun: { id: run.id, status: 'queued' },
    });
    expect(await repository.version(workflow.id, 9)).toBeNull();
    expect((await repository.versionById(workflow.latest.id))?.number).toBe(1);
    expect(await repository.versionById('nope')).toBeNull();
  });

  it('only hides a workflow a run uses, and deletes one nobody used — S-52', async () => {
    const used = await created();
    const runs = new DrizzleWorkflowRunRepository(aPersistenceContext(connection.db));
    const run = aRun(used.id, used.latest.id);
    await runs.create(run, null);
    const unused = await created();

    expect(await repository.remove(used.id, WORKFLOW_NOW)).toBe('hidden');
    expect(await repository.find(used.id, WORKFLOW_OWNER)).toBeNull();
    expect((await repository.list(WORKFLOW_OWNER)).some((item) => item.id === used.id)).toBe(false);
    expect((await runs.read(run.id, WORKFLOW_OWNER))?.versionId).toBe(used.latest.id);
    expect(await repository.version(used.id, 1)).not.toBeNull();

    expect(await repository.remove(unused.id, WORKFLOW_NOW)).toBe('deleted');
    expect(await repository.version(unused.id, 1)).toBeNull();
  });

  it('lists the workflows that are on with their active version, and holds triggers once — D-18', async () => {
    const workflow = await created();
    expect(await repository.activeWorkflow(workflow.id)).toBeNull();
    await repository.activate(workflow.id, {
      id: anId(),
      version: 1,
      contentHash: 'h',
      activatedAt: WORKFLOW_NOW,
      activatedBy: WORKFLOW_OWNER,
    });
    expect(await repository.activeWorkflow(workflow.id)).toMatchObject({
      id: workflow.id,
      userId: WORKFLOW_OWNER,
      version: { number: 1 },
    });
    expect((await repository.activeWorkflows()).some((active) => active.id === workflow.id)).toBe(
      true,
    );

    const held = (eventId: string, expiresAt = new Date(WORKFLOW_NOW.getTime() + 60_000)) => ({
      id: anId('01JWH'),
      userId: 'auth|held',
      workflowId: workflow.id,
      eventId,
      fact: { on: 'manual', depth: 0, data: {} },
      manual: null,
      receivedAt: WORKFLOW_NOW,
      expiresAt,
    });
    const first = held('e1');
    expect(await repository.hold(first)).toBe('held');
    expect(await repository.hold(held('e1'))).toBe('duplicate');
    await repository.hold(held('e2', new Date(WORKFLOW_NOW.getTime() - 1)));
    expect(await repository.heldCountOf(workflow.id)).toBe(2);
    expect(await repository.heldCount('auth|held')).toBe(2);
    expect(await repository.dropExpiredHeld(WORKFLOW_NOW)).toBe(1);
    expect((await repository.heldOf('auth|held')).map((trigger) => trigger.eventId)).toEqual([
      'e1',
    ]);
    expect(await repository.releaseHeld(first.id)).toBe(true);
    expect(await repository.releaseHeld(first.id)).toBe(false);
    await repository.hold(held('e3'));
    expect(await repository.dropHeldOf(workflow.id)).toBe(1);
  });

  it('keeps the global switch per person, and counts what it holds — S-65', async () => {
    expect(await repository.paused('auth|switch')).toBe(false);
    await repository.setPaused('auth|switch', true, WORKFLOW_NOW);
    await repository.setPaused('auth|switch', true, new Date(WORKFLOW_NOW.getTime() + 1_000));
    expect(await repository.paused('auth|switch')).toBe(true);
    expect(await repository.paused(WORKFLOW_STRANGER)).toBe(false);
    await repository.setPaused('auth|switch', false, WORKFLOW_NOW);
    expect(await repository.paused('auth|switch')).toBe(false);
    expect(await repository.heldCount('auth|switch')).toBe(0);
  });

  it('finds the workflow that carries a model’s runs, and never lists it — plan 34, S-164', async () => {
    const user = `auth|${anId()}`;
    const carrier = await repository.create(
      { id: anId(), userId: user, name: 'workflow.template.batchesTitle', template: 'batches' },
      aVersion(),
    );
    const mine = await repository.create({ id: anId(), userId: user, name: 'Meu' }, aVersion());

    expect((await repository.findTemplate(user, 'batches'))?.id).toBe(carrier.id);
    expect(await repository.findTemplate(user, 'workItem')).toBeNull();
    expect((await repository.list(user)).map((workflow) => workflow.id)).toEqual([mine.id]);
  });
});
