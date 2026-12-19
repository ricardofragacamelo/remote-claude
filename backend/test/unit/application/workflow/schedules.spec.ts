import { describe, expect, it } from 'vitest';

import {
  dueTimes,
  MAX_DUE_TIMES,
  MAX_SCHEDULE_MISSES,
  ScheduleFiring,
  scheduleEventId,
  ScheduleTriggers,
  stallLimitMs,
  WorkflowScheduleReads,
} from '@application/workflow';
import type { IndexedWorkflow, TriggerIndex, WorkflowChanges } from '@application/workflow';
import { cronerNextFire } from '@adapter/outbound/workflow/croner-next-fire';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { InMemoryWorkflowRunRepository } from '../../../support/fakes/in-memory-workflow-run.repository';
import { InMemoryWorkflowSchedules } from '../../../support/fakes/in-memory-workflow-schedules';
import { triggered, triggerHarness } from '../../../support/workflow/trigger-harness';

/** A workflow fired by [cron] — in [zone] when one is said —, whose step only tells. */
function scheduled(cron: string, extra = '', zone: string | null = null): string {
  const timezone = zone === null ? '' : `, timezone: "${zone}"`;
  return triggered(`trigger: { on: schedule, cron: "${cron}"${timezone} }`, extra);
}

const at = (iso: string) => new Date(iso);

/** A harness at [now], with a scheduled workflow on, and its job begun at [now]. */
async function onAt(now: string, text: string, options: Parameters<typeof triggerHarness>[0] = {}) {
  const harness = triggerHarness(options);
  harness.clock.set(at(now));
  const id = await harness.active(text);
  harness.firing.begin(at(now));
  return { harness, id };
}

/** The clock at [iso], the job having looked a moment before — as it does every tick. */
async function lookAt(harness: ReturnType<typeof triggerHarness>, iso: string): Promise<void> {
  harness.clock.set(new Date(at(iso).getTime() - 20_000));
  await harness.firing.pass();
  harness.clock.set(at(iso));
}

describe('the schedule written by the activation — plan 37, B-12', () => {
  it('counts the next time from the activation: 09:05 never fires the 09:00 of that day — S-76', async () => {
    const { harness, id } = await onAt('2026-12-07T09:05:00Z', scheduled('0 9 * * *'));

    expect(await harness.schedules.find(id)).toMatchObject({
      userId: WORKFLOW_OWNER,
      version: 1,
      cron: '0 9 * * *',
      timezone: 'UTC',
      nextFireAt: at('2026-12-08T09:00:00Z'),
      lastFiredAt: null,
      lastEvaluatedAt: at('2026-12-07T09:05:00Z'),
      missed: [],
    });
    expect(harness.changes.at(-1)).toMatchObject({
      workflowId: id,
      change: 'rescheduled',
      version: 1,
      schedule: { nextFireAt: '2026-12-08T09:00:00.000Z', lastFiredAt: null, missed: [] },
    });
  });

  it('goes with a deactivation and a deletion, and comes back from now — S-77', async () => {
    const { harness, id } = await onAt('2026-12-07T09:05:00Z', scheduled('0 9 * * *'));
    await harness.definitions.deactivate(id, WORKFLOW_OWNER);
    expect(await harness.schedules.find(id)).toBeNull();

    harness.clock.set(at('2026-12-08T09:30:00Z'));
    const workflow = await harness.definitions.read(id, WORKFLOW_OWNER);
    await harness.definitions.activate(id, WORKFLOW_OWNER, 1, workflow.latest.contentHash);
    expect((await harness.schedules.find(id))?.nextFireAt).toEqual(at('2026-12-09T09:00:00Z'));

    await harness.definitions.remove(id, WORKFLOW_OWNER);
    expect(await harness.schedules.find(id)).toBeNull();
  });

  it('is written again by another version, and goes with one that has no schedule — S-78', async () => {
    const { harness, id } = await onAt('2026-12-07T09:05:00Z', scheduled('0 9 * * *'));
    const two = await harness.definitions.save(id, WORKFLOW_OWNER, scheduled('30 18 * * *'), 1);
    await harness.definitions.activate(id, WORKFLOW_OWNER, 2, two.workflow.latest.contentHash);
    expect(await harness.schedules.find(id)).toMatchObject({
      version: 2,
      cron: '30 18 * * *',
      nextFireAt: at('2026-12-07T18:30:00Z'),
    });

    const three = await harness.definitions.save(
      id,
      WORKFLOW_OWNER,
      triggered('trigger: { on: manual }'),
      2,
    );
    await harness.definitions.activate(id, WORKFLOW_OWNER, 3, three.workflow.latest.contentHash);
    expect(await harness.schedules.find(id)).toBeNull();
  });

  it('writes one row for the same version activated twice — S-79', async () => {
    const { harness, id } = await onAt('2026-12-07T09:05:00Z', scheduled('0 9 * * *'));
    const workflow = await harness.definitions.read(id, WORKFLOW_OWNER);
    await harness.definitions.activate(id, WORKFLOW_OWNER, 1, workflow.latest.contentHash);
    await harness.scheduleTriggers.changed(id);

    expect(harness.schedules.puts).toHaveLength(1);
    expect(harness.schedules.rows.size).toBe(1);
  });

  it('keeps the zone of the server at activation, whatever it becomes — S-115', async () => {
    const harness = triggerHarness();
    harness.clock.set(at('2026-12-07T05:00:00Z'));
    harness.zone.value = 'Europe/Berlin';
    const id = await harness.active(scheduled('0 9 * * *'));
    harness.zone.value = 'America/New_York';
    await harness.scheduleTriggers.startAll();

    expect(await harness.schedules.find(id)).toMatchObject({
      timezone: 'Europe/Berlin',
      nextFireAt: at('2026-12-07T08:00:00Z'),
    });
  });

  it('keeps the zone written, and reads it as the platform names it', async () => {
    const { harness, id } = await onAt(
      '2026-12-07T05:00:00Z',
      scheduled('0 9 * * *', '', 'america/sao_paulo'),
    );
    expect((await harness.schedules.find(id))?.timezone).toBe('America/Sao_Paulo');
  });

  it('sets the rows right at boot: none for what is off, one for what is on, the same kept', async () => {
    const { harness, id } = await onAt('2026-12-07T09:05:00Z', scheduled('0 9 * * *'));
    const other = await harness.active(scheduled('0 12 * * *'));
    harness.schedules.rows.delete(other);
    harness.schedules.patch(id, { nextFireAt: at('2026-12-01T09:00:00Z') });
    await harness.schedules.put({
      workflowId: 'gone',
      userId: WORKFLOW_OWNER,
      version: 1,
      cron: '0 9 * * *',
      timezone: 'UTC',
      nextFireAt: at('2026-12-08T09:00:00Z'),
      evaluatedAt: at('2026-12-07T09:05:00Z'),
    });

    await harness.scheduleTriggers.startAll();

    expect([...harness.schedules.rows.keys()].sort()).toEqual([id, other].sort());
    // What passed while the backend was down is left for the job to skip and record (D-05).
    expect((await harness.schedules.find(id))?.nextFireAt).toEqual(at('2026-12-01T09:00:00Z'));
  });

  it('writes a version again at boot when the row is of another', async () => {
    const { harness, id } = await onAt('2026-12-07T09:05:00Z', scheduled('0 9 * * *'));
    harness.schedules.patch(id, { version: 7 });
    await harness.scheduleTriggers.startAll();
    expect((await harness.schedules.find(id))?.version).toBe(1);
  });

  it('writes no row for a schedule that no longer reads, or never comes again', async () => {
    const schedules = new InMemoryWorkflowSchedules();
    const entry = (cron: string) =>
      ({
        workflowId: 'w1',
        userId: WORKFLOW_OWNER,
        name: 'W',
        versionId: 'v1',
        version: 1,
        definition: { trigger: { on: 'schedule', where: null, fields: { cron } } },
      }) as unknown as IndexedWorkflow;
    let current = entry('not a cron');
    const index = { entry: () => current, entriesFor: () => [current] } as unknown as TriggerIndex;
    const changes: WorkflowChanges = { changed: () => undefined };
    const triggers = new ScheduleTriggers(
      index,
      schedules,
      { next: () => null, serverZone: () => 'UTC' },
      new FixedClock(at('2026-12-07T09:00:00Z')),
      { paused: () => Promise.resolve(false) },
      changes,
    );
    await triggers.changed('w1');
    expect(schedules.rows.size).toBe(0);

    current = entry('0 9 * * *');
    await triggers.startAll();
    expect(schedules.rows.size).toBe(0);
    expect(triggers.admit()).toBeUndefined();
  });
});

describe('the pass of the job — plan 37, B-13', () => {
  it('fires a due time once, as a schedule, and moves the row on — S-81', async () => {
    const { harness, id } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    await lookAt(harness, '2026-12-07T09:00:10Z');

    expect(await harness.firing.pass()).toEqual({
      fired: 1,
      missed: 0,
      passed: 0,
      raced: 0,
      ended: 0,
    });

    const [run] = [...harness.runs.runs.values()];
    expect(run?.trigger).toMatchObject({
      on: 'schedule',
      eventId: scheduleEventId(id, at('2026-12-07T09:00:00Z')),
      data: { firedAt: '2026-12-07T09:00:00.000Z' },
    });
    expect(await harness.schedules.find(id)).toMatchObject({
      nextFireAt: at('2026-12-08T09:00:00Z'),
      lastFiredAt: at('2026-12-07T09:00:00Z'),
      lastEvaluatedAt: at('2026-12-07T09:00:10Z'),
    });
    expect(harness.changes.at(-1)).toMatchObject({
      change: 'rescheduled',
      schedule: { lastFiredAt: '2026-12-07T09:00:00.000Z' },
    });
    expect(await harness.firing.pass()).toMatchObject({ fired: 0 });
  });

  it('never fires twice a time whose run was created before a fall — S-82', async () => {
    const { harness, id } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    harness.clock.set(at('2026-12-07T09:00:05Z'));
    // The run was created with its key, and the backend fell before the row moved on.
    await harness.triggers.onFact({
      on: 'schedule',
      eventId: scheduleEventId(id, at('2026-12-07T09:00:00Z')),
      userId: WORKFLOW_OWNER,
      depth: 0,
      workflowId: id,
      data: { firedAt: '2026-12-07T09:00:00.000Z' },
    });
    harness.clock.set(at('2026-12-07T09:02:00Z'));
    harness.firing.begin(at('2026-12-07T09:01:00Z'));

    expect(await harness.firing.pass()).toMatchObject({ fired: 1, missed: 0 });
    expect(harness.runs.runs.size).toBe(1);
    expect(await harness.schedules.find(id)).toMatchObject({
      lastFiredAt: at('2026-12-07T09:00:00Z'),
      missed: [],
    });
  });

  it('fires a time once with two passes at the same time — S-83', async () => {
    const { harness } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    await lookAt(harness, '2026-12-07T09:00:10Z');

    const reports = await Promise.all([harness.firing.pass(), harness.firing.pass()]);

    expect(harness.runs.runs.size).toBe(1);
    expect(reports.map((report) => report.fired + report.raced)).toEqual([1, 1]);
  });

  it('skips what passed while the backend was down, and records the latest with the count — S-84', async () => {
    const { harness, id } = await onAt('2026-12-07T07:00:00Z', scheduled('0 9,10,11 * * *'));
    harness.clock.set(at('2026-12-07T12:00:00Z'));
    harness.firing.begin(at('2026-12-07T12:00:00Z'));

    expect(await harness.firing.pass()).toMatchObject({ fired: 0, missed: 1 });
    expect(harness.runs.runs.size).toBe(0);
    expect(await harness.schedules.find(id)).toMatchObject({
      nextFireAt: at('2026-12-08T09:00:00Z'),
      lastFiredAt: null,
      missed: [{ at: at('2026-12-07T11:00:00Z'), reason: 'backendDown', skipped: 2 }],
    });
  });

  it('tells every miss in the centre and writes it in the trail — S-85', async () => {
    const { harness, id } = await onAt('2026-12-07T07:00:00Z', scheduled('0 9 * * *'));
    harness.clock.set(at('2026-12-07T09:30:00Z'));
    harness.firing.begin(at('2026-12-07T09:30:00Z'));
    await harness.firing.pass();

    const miss = { at: at('2026-12-07T09:00:00Z'), reason: 'backendDown', skipped: 0 };
    expect(harness.missed).toEqual([
      { userId: WORKFLOW_OWNER, workflowId: id, workflow: 'W', miss },
    ]);
    expect(harness.trail).toEqual([
      {
        userId: WORKFLOW_OWNER,
        kind: 'workflow.scheduleMissed',
        subjectId: id,
        subjectLabel: 'W',
        details: { version: 1, at: '2026-12-07T09:00:00.000Z', reason: 'backendDown', skipped: 0 },
        at: at('2026-12-07T09:30:00Z'),
      },
    ]);
  });

  it('records a time skipped by concurrency: skip while a run goes on — S-86', async () => {
    const { harness, id } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    await harness.manual.start(id, WORKFLOW_OWNER, {}, 'web');
    await lookAt(harness, '2026-12-07T09:00:10Z');

    expect(await harness.firing.pass()).toMatchObject({ missed: 1 });
    expect(harness.runs.runs.size).toBe(1);
    expect((await harness.schedules.find(id))?.missed).toEqual([
      { at: at('2026-12-07T09:00:00Z'), reason: 'concurrency', skipped: 0 },
    ]);
  });

  it('puts the time in the queue under concurrency: queue — S-87', async () => {
    const { harness, id } = await onAt(
      '2026-12-07T08:00:00Z',
      scheduled('0 9 * * *', 'limits: { concurrency: queue }'),
    );
    await harness.manual.start(id, WORKFLOW_OWNER, {}, 'web');
    await lookAt(harness, '2026-12-07T09:00:10Z');

    expect(await harness.firing.pass()).toMatchObject({ fired: 1, missed: 0 });
    expect(harness.runs.runs.size).toBe(2);
  });

  it('records a time skipped because the runs of the hour reached the limit — S-88', async () => {
    const { harness, id } = await onAt(
      '2026-12-07T08:30:00Z',
      scheduled('0 9 * * *', 'limits: { maxRunsPerHour: 1, concurrency: queue }'),
    );
    await harness.manual.start(id, WORKFLOW_OWNER, {}, 'web');
    await lookAt(harness, '2026-12-07T09:00:10Z');

    await harness.firing.pass();
    expect((await harness.schedules.find(id))?.missed).toEqual([
      { at: at('2026-12-07T09:00:00Z'), reason: 'rate', skipped: 0 },
    ]);
  });

  it('carries the language of the activation — S-89', async () => {
    const harness = triggerHarness();
    harness.clock.set(at('2026-12-07T08:00:00Z'));
    const workflow = await harness.definitions.create(WORKFLOW_OWNER, scheduled('0 9 * * *'));
    await harness.definitions.activate(
      workflow.id,
      WORKFLOW_OWNER,
      1,
      workflow.latest.contentHash,
      'pt-BR',
    );
    harness.firing.begin(at('2026-12-07T08:00:00Z'));
    await lookAt(harness, '2026-12-07T09:00:10Z');
    await harness.firing.pass();

    expect([...harness.runs.runs.values()][0]?.locale).toBe('pt-BR');
  });

  it('records a time the switch held, and keeps the row — S-80', async () => {
    const { harness, id } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    expect(await harness.schedules.find(id)).not.toBeNull();
    await lookAt(harness, '2026-12-07T09:00:10Z');

    expect(await harness.firing.pass()).toMatchObject({ missed: 1 });
    expect(harness.runs.runs.size).toBe(0);
    expect((await harness.schedules.find(id))?.missed).toEqual([
      { at: at('2026-12-07T09:00:00Z'), reason: 'paused', skipped: 0 },
    ]);
    expect(harness.changes.at(-1)?.schedule?.nextFireAt).toBeNull();
  });

  it('skips a time on a row the job had not looked at for long — the e2e way (D-18)', async () => {
    const { harness, id } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    await lookAt(harness, '2026-12-07T09:00:10Z');
    harness.schedules.patch(id, { lastEvaluatedAt: at('2026-12-07T08:30:00Z') });
    expect(stallLimitMs(30_000)).toBe(150_000);

    expect(await harness.firing.pass()).toMatchObject({ missed: 1 });

    // The same row, looked at a moment ago and due a second ago: it fires.
    harness.schedules.patch(id, {
      nextFireAt: at('2026-12-07T09:00:09Z'),
      lastEvaluatedAt: at('2026-12-07T09:00:00Z'),
    });
    expect(await harness.firing.pass()).toMatchObject({ fired: 1 });
  });

  it('skips several times due at once on a backend that was up', async () => {
    const { harness, id } = await onAt(
      '2026-12-07T08:58:00Z',
      scheduled('* * * * *', 'limits: { maxRunsPerHour: 60 }'),
    );
    harness.clock.set(at('2026-12-07T09:00:30Z'));
    harness.schedules.patch(id, { lastEvaluatedAt: at('2026-12-07T09:00:00Z') });

    await harness.firing.pass();
    expect((await harness.schedules.find(id))?.missed).toEqual([
      { at: at('2026-12-07T09:00:00Z'), reason: 'backendDown', skipped: 1 },
    ]);
  });

  it('keeps the newest twenty misses', async () => {
    const { harness, id } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    const old = Array.from({ length: MAX_SCHEDULE_MISSES }, (_, index) => ({
      at: at(`2026-11-${String(index + 1).padStart(2, '0')}T09:00:00Z`),
      reason: 'paused' as const,
      skipped: 0,
    })).reverse();
    harness.schedules.patch(id, { missed: old });
    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    await lookAt(harness, '2026-12-07T09:00:10Z');
    await harness.firing.pass();

    const missed = (await harness.schedules.find(id))?.missed ?? [];
    expect(missed).toHaveLength(MAX_SCHEDULE_MISSES);
    expect(missed[0]?.at).toEqual(at('2026-12-07T09:00:00Z'));
    expect(missed.at(-1)?.at).toEqual(at('2026-11-02T09:00:00Z'));
  });

  it('runs nothing and misses nothing when the where says no to the time', async () => {
    const { harness, id } = await onAt(
      '2026-12-07T08:00:00Z',
      triggered(
        'trigger: { on: schedule, cron: "0 9 * * *", where: { firedAt: { startsWith: "1999" } } }',
      ),
    );
    await lookAt(harness, '2026-12-07T09:00:10Z');

    expect(await harness.firing.pass()).toMatchObject({ passed: 1 });
    expect(harness.runs.runs.size).toBe(0);
    expect(await harness.schedules.find(id)).toMatchObject({
      nextFireAt: at('2026-12-08T09:00:00Z'),
      lastFiredAt: null,
      missed: [],
    });
  });

  it('moves on a row whose workflow is not on as that version, firing nothing', async () => {
    const { harness, id } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    harness.schedules.patch(id, { version: 9 });
    await lookAt(harness, '2026-12-07T09:00:10Z');

    expect(await harness.firing.pass()).toMatchObject({ passed: 1 });
    expect(harness.runs.runs.size).toBe(0);
  });

  it('does nothing before the boot set the schedules right', async () => {
    const harness = triggerHarness();
    harness.clock.set(at('2026-12-07T08:00:00Z'));
    const id = await harness.active(scheduled('0 9 * * *'));
    await lookAt(harness, '2026-12-07T09:00:10Z');

    expect(await harness.firing.pass()).toEqual({
      fired: 0,
      missed: 0,
      passed: 0,
      raced: 0,
      ended: 0,
    });
    expect((await harness.schedules.find(id))?.nextFireAt).toEqual(at('2026-12-07T09:00:00Z'));
  });

  it('removes a schedule that never comes again', async () => {
    const runs = new InMemoryWorkflowRunRepository();
    const schedules = new InMemoryWorkflowSchedules();
    await schedules.put({
      workflowId: 'w1',
      userId: WORKFLOW_OWNER,
      version: 1,
      cron: '0 9 * * *',
      timezone: 'UTC',
      nextFireAt: at('2026-12-07T09:00:00Z'),
      evaluatedAt: at('2026-12-07T08:59:00Z'),
    });
    const firing = new ScheduleFiring({
      schedules,
      runs,
      index: { entry: () => null } as unknown as TriggerIndex,
      triggers: { onFact: () => Promise.resolve([]) },
      workflows: { paused: () => Promise.resolve(false) },
      next: () => null,
      clock: new FixedClock(at('2026-12-07T09:00:10Z')),
      notices: { scheduleMissed: () => undefined },
      trail: { record: () => Promise.resolve() },
      changes: { changed: () => undefined },
      tickMs: () => 30_000,
    });
    firing.begin(at('2026-12-07T08:00:00Z'));

    expect(await firing.pass()).toMatchObject({ ended: 1 });
    expect(schedules.rows.size).toBe(0);
  });
});

describe('the due times of a schedule', () => {
  const schedule = { cron: '* * * * *', timezone: 'UTC' };

  it('counts each time up to now, and the next one after it', () => {
    expect(
      dueTimes(schedule, at('2026-12-07T09:00:00Z'), at('2026-12-07T09:02:30Z'), cronerNextFire),
    ).toEqual({
      first: at('2026-12-07T09:00:00Z'),
      latest: at('2026-12-07T09:02:00Z'),
      count: 3,
      following: at('2026-12-07T09:03:00Z'),
    });
  });

  it('stops counting at the ceiling, and jumps to the next time after now', () => {
    const second = (_: unknown, after: Date) => new Date(after.getTime() + 1_000);
    const found = dueTimes(
      schedule,
      at('2026-01-01T00:00:00Z'),
      at('2026-12-01T00:00:00Z'),
      second,
    );
    expect(found.count).toBe(MAX_DUE_TIMES);
    expect(found.following).toEqual(at('2026-12-01T00:00:01Z'));
  });
});

describe('the schedules as the screens read them — plan 37, B-14', () => {
  it('lists the caller’s, gives one only to its owner, and no next time while paused — S-91', async () => {
    const { harness, id } = await onAt('2026-12-07T08:00:00Z', scheduled('0 9 * * *'));
    const reads = new WorkflowScheduleReads(harness.schedules, harness.workflows);

    expect((await reads.ofUser(WORKFLOW_OWNER)).get(id)).toEqual({
      cron: '0 9 * * *',
      timezone: 'UTC',
      nextFireAt: '2026-12-07T09:00:00.000Z',
      lastFiredAt: null,
      missed: [],
    });
    expect(await reads.of(id, 'auth|somebody-else')).toBeNull();
    expect(await reads.of('none', WORKFLOW_OWNER)).toBeNull();

    await harness.definitions.setPaused(WORKFLOW_OWNER, true);
    expect((await reads.of(id, WORKFLOW_OWNER))?.nextFireAt).toBeNull();
  });
});
