import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import type { Envelope } from '@remote-claude/contracts';

import { CLOCK } from '@application/shared';
import { ScheduleFiring, scheduleEventId, WorkflowTriggers } from '@application/workflow';
import { WorkflowScheduleJob } from '@infra/jobs/workflow-schedule.job';
import { SUBJECT } from '../../../../support/app/test-app';
import { waitFor } from '../../../../support/app/wait-for';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { startWorkflowApp } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const at = (iso: string) => new Date(iso);

/** A workflow fired by [cron] in UTC, whose steps are [steps] (a notice by default). */
function scheduled(
  cron: string,
  options: { readonly name?: string; readonly limits?: string; readonly steps?: string } = {},
): string {
  return [
    'format: remote-claude/workflow@1',
    `name: ${options.name ?? 'Nightly'}`,
    `trigger: { on: schedule, cron: "${cron}", timezone: UTC }`,
    options.limits ?? '',
    'steps:',
    options.steps ?? '  tell: { action: notify, message: m }',
    '',
  ].join('\n');
}

interface ScheduleRow extends Record<string, unknown> {
  readonly workflow_id: string;
  readonly version: number;
  readonly cron: string;
  readonly timezone: string;
  readonly next_fire_at: Date;
  readonly last_fired_at: Date | null;
  readonly last_evaluated_at: Date;
  readonly missed: { at: string; reason: string; skipped: number }[];
}

/**
 * The schedules against the real application (plan 37, B-12…B-14): the activation writing the row in
 * PostgreSQL, the pass of the job firing through the trigger path of plan 32 with a clock the suite
 * moves, the misses in the centre and the trail, and the block on the routes and the socket.
 */
describe('the schedules of the workflows', () => {
  const clock = new FixedClock(at('2026-12-07T08:00:00Z'));
  let w: WorkflowApp;
  let firing: ScheduleFiring;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    // The job's own cadence is far: each test runs the pass when it chooses.
    w = await startWorkflowApp({ RC_WORKFLOW_SCHEDULE_TICK_MS: '300000' }, (builder) =>
      builder.overrideProvider(CLOCK).useValue(clock),
    );
    firing = w.harness.app.get(ScheduleFiring);
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
    clock.set(at('2026-12-07T08:00:00Z'));
    firing.begin(at('2026-12-07T00:00:00Z'));
  });

  afterEach(() => {
    for (const socket of open.splice(0)) {
      socket.close();
    }
  });

  /** A timestamp as PostgreSQL writes it as text, read back as an instant. */
  const instant = (value: unknown): Date | null =>
    value === null ? null : new Date(String(value).replace(' ', 'T').replace(/\+00$/, 'Z'));

  const rowOf = async (id: string): Promise<ScheduleRow | undefined> => {
    const row = (
      await w.query<ScheduleRow>(sql`SELECT * FROM workflow_schedules WHERE workflow_id = ${id}`)
    )[0];
    return row === undefined
      ? undefined
      : {
          ...row,
          next_fire_at: instant(row.next_fire_at) as Date,
          last_fired_at: instant(row.last_fired_at),
          last_evaluated_at: instant(row.last_evaluated_at) as Date,
        };
  };

  const runsOf = (id: string) =>
    w.query<{ id: string; trigger: Record<string, unknown>; locale: string | null }>(
      sql`SELECT id, trigger, locale FROM workflow_runs WHERE workflow_id = ${id} ORDER BY created_at`,
    );

  /** The clock at [iso], the job having looked a moment before — as it does every tick. */
  async function lookAt(iso: string): Promise<void> {
    clock.set(new Date(at(iso).getTime() - 20_000));
    await firing.pass();
    clock.set(at(iso));
  }

  /** A workflow of [text], created at the clock and turned on. */
  async function activated(text: string): Promise<{ id: string; hash: string }> {
    return w.activate(text);
  }

  async function detail(id: string): Promise<Record<string, unknown>> {
    return (await w.http().get(`/workflows/${id}`).set(w.auth()).expect(200)).body as Record<
      string,
      unknown
    >;
  }

  describe('the row the activation writes — B-12', () => {
    it('counts from the activation, and the routes carry it — S-76, S-91', async () => {
      clock.set(at('2026-12-07T09:05:00Z'));
      const { id } = await activated(scheduled('0 9 * * *'));

      expect(await rowOf(id)).toMatchObject({
        version: 1,
        cron: '0 9 * * *',
        timezone: 'UTC',
        next_fire_at: at('2026-12-08T09:00:00Z'),
        last_fired_at: null,
        last_evaluated_at: at('2026-12-07T09:05:00Z'),
        missed: [],
      });
      const schedule = {
        cron: '0 9 * * *',
        timezone: 'UTC',
        nextFireAt: '2026-12-08T09:00:00.000Z',
        lastFiredAt: null,
        missed: [],
      };
      expect((await detail(id))['schedule']).toEqual(schedule);
      const list = await w.http().get('/workflows').set(w.auth()).expect(200);
      expect(list.body.items[0].schedule).toEqual(schedule);
    });

    it('says null for a workflow with another trigger', async () => {
      const { id } = await activated(
        'format: remote-claude/workflow@1\nname: Hand\ntrigger: { on: manual }\nsteps:\n  tell: { action: notify, message: m }\n',
      );
      expect((await detail(id))['schedule']).toBeNull();
    });

    it('goes with a deactivation and a deletion, and comes back from now — S-77', async () => {
      clock.set(at('2026-12-07T09:05:00Z'));
      const { id, hash } = await activated(scheduled('0 9 * * *'));
      await w.http().delete(`/workflows/${id}/activation`).set(w.auth()).expect(204);
      expect(await rowOf(id)).toBeUndefined();

      clock.set(at('2026-12-08T09:30:00Z'));
      await w
        .http()
        .post(`/workflows/${id}/activation`)
        .set(w.auth())
        .send({ version: 1, contentHash: hash })
        .expect(200);
      expect((await rowOf(id))?.next_fire_at).toEqual(at('2026-12-09T09:00:00Z'));

      await w.http().delete(`/workflows/${id}`).set(w.auth()).expect(204);
      expect(await rowOf(id)).toBeUndefined();
    });

    it('is written again by another version, and goes with one with no schedule — S-78', async () => {
      const { id } = await activated(scheduled('0 9 * * *'));
      const save = async (yaml: string, expected: number) =>
        (
          await w
            .http()
            .put(`/workflows/${id}`)
            .set(w.auth({ 'if-match': String(expected) }))
            .send({ yaml })
            .expect(200)
        ).body.latest.head.contentHash as string;
      const activate = (version: number, contentHash: string) =>
        w
          .http()
          .post(`/workflows/${id}/activation`)
          .set(w.auth())
          .send({ version, contentHash })
          .expect(200);

      const activatedTwo = await activate(2, await save(scheduled('30 18 * * *'), 1));
      expect(activatedTwo.body.schedule).toMatchObject({ nextFireAt: '2026-12-07T18:30:00.000Z' });
      expect(await rowOf(id)).toMatchObject({ version: 2, cron: '30 18 * * *' });

      await activate(
        3,
        await save(
          'format: remote-claude/workflow@1\nname: Nightly\ntrigger: { on: manual }\nsteps:\n  tell: { action: notify, message: m }\n',
          2,
        ),
      );
      expect(await rowOf(id)).toBeUndefined();
    });

    it('keeps one row for the same version activated twice — S-79', async () => {
      const { id, hash } = await activated(scheduled('0 9 * * *'));
      clock.set(at('2026-12-07T08:30:00Z'));
      await w
        .http()
        .post(`/workflows/${id}/activation`)
        .set(w.auth())
        .send({ version: 1, contentHash: hash })
        .expect(200);

      const rows = await w.query(sql`SELECT workflow_id FROM workflow_schedules`);
      expect(rows).toHaveLength(1);
      expect((await rowOf(id))?.last_evaluated_at).toEqual(at('2026-12-07T08:00:00Z'));
    });

    it('keeps the row while paused, records the time as paused, and shows no next time — S-80', async () => {
      const { id } = await activated(scheduled('0 9 * * *'));
      await w.http().put('/workflows/pause').set(w.auth()).send({ paused: true }).expect(200);
      await lookAt('2026-12-07T09:00:10Z');
      await firing.pass();

      expect(await runsOf(id)).toEqual([]);
      expect((await rowOf(id))?.missed).toEqual([
        { at: '2026-12-07T09:00:00.000Z', reason: 'paused', skipped: 0 },
      ]);
      expect((await detail(id))['schedule']).toMatchObject({ nextFireAt: null });
    });
  });

  describe('the pass of the job — B-13', () => {
    it('fires a due time as a schedule, and moves the row on — S-81', async () => {
      const { id } = await activated(scheduled('0 9 * * *'));
      await lookAt('2026-12-07T09:00:10Z');
      await w.harness.app.get(WorkflowScheduleJob).passNow();

      const runs = await runsOf(id);
      expect(runs).toHaveLength(1);
      expect(runs[0]?.trigger).toMatchObject({
        on: 'schedule',
        eventId: scheduleEventId(id, at('2026-12-07T09:00:00Z')),
        data: { firedAt: '2026-12-07T09:00:00.000Z' },
      });
      expect(await rowOf(id)).toMatchObject({
        next_fire_at: at('2026-12-08T09:00:00Z'),
        last_fired_at: at('2026-12-07T09:00:00Z'),
      });
    });

    it('never fires twice a time whose run was made before the row moved — S-82', async () => {
      const { id } = await activated(scheduled('0 9 * * *'));
      await lookAt('2026-12-07T09:00:10Z');
      await firing.pass();
      // The backend fell after the key and before the row moved on; it comes back a minute later.
      await w.query(
        sql`UPDATE workflow_schedules SET next_fire_at = ${at('2026-12-07T09:00:00Z')}, last_fired_at = NULL WHERE workflow_id = ${id}`,
      );
      clock.set(at('2026-12-07T09:01:30Z'));
      firing.begin(at('2026-12-07T09:01:00Z'));

      expect(await firing.pass()).toMatchObject({ fired: 1, missed: 0 });
      expect(await runsOf(id)).toHaveLength(1);
      expect((await rowOf(id))?.last_fired_at).toEqual(at('2026-12-07T09:00:00Z'));
    });

    it('fires once with two passes at the same time — S-83', async () => {
      const { id } = await activated(scheduled('0 9 * * *'));
      await lookAt('2026-12-07T09:00:10Z');

      const reports = await Promise.all([firing.pass(), firing.pass()]);

      expect(await runsOf(id)).toHaveLength(1);
      expect(reports.reduce((sum, report) => sum + report.fired + report.raced, 0)).toBe(2);
    });

    it('skips what passed while the backend was down, and tells it — S-84, S-85', async () => {
      clock.set(at('2026-12-07T07:00:00Z'));
      const { id } = await activated(scheduled('0 9,10,11 * * *'));
      clock.set(at('2026-12-07T12:00:00Z'));
      firing.begin(at('2026-12-07T12:00:00Z'));

      await firing.pass();

      expect(await runsOf(id)).toEqual([]);
      expect(await rowOf(id)).toMatchObject({
        next_fire_at: at('2026-12-08T09:00:00Z'),
        missed: [{ at: '2026-12-07T11:00:00.000Z', reason: 'backendDown', skipped: 2 }],
      });
      const audit = await w.query<{ kind: string; details: Record<string, unknown> }>(
        sql`SELECT kind, details FROM audit_events WHERE kind = 'workflow.scheduleMissed'`,
      );
      expect(audit).toEqual([
        {
          kind: 'workflow.scheduleMissed',
          details: {
            version: 1,
            at: '2026-12-07T11:00:00.000Z',
            reason: 'backendDown',
            skipped: 2,
          },
        },
      ]);
      const notices = await waitFor(
        'the miss in the centre',
        () =>
          w.query<{ message_key: string; params: Record<string, unknown>; severity: string }>(
            sql`SELECT message_key, params, severity FROM notifications WHERE message_key LIKE 'notification.workflow.scheduleMissed%'`,
          ),
        (rows) => rows.length === 1,
      );
      expect(notices).toEqual([
        {
          message_key: 'notification.workflow.scheduleMissedBackendDown',
          params: { workflow: 'Nightly', times: 3 },
          severity: 'info',
        },
      ]);
    });

    it('records the time a running run kept from firing under concurrency: skip — S-86', async () => {
      const { id } = await activated(
        scheduled('0 9 * * *', { steps: '  hold: { action: wait, for: 1h }' }),
      );
      const runId = await w.runOf(id);
      await w.until(runId, (run) => run.status !== 'queued', 'started');
      await lookAt('2026-12-07T09:00:10Z');

      expect(await firing.pass()).toMatchObject({ missed: 1 });
      expect(await runsOf(id)).toHaveLength(1);
      expect((await rowOf(id))?.missed).toEqual([
        { at: '2026-12-07T09:00:00.000Z', reason: 'concurrency', skipped: 0 },
      ]);
    });

    it('queues the time behind a running run under concurrency: queue — S-87', async () => {
      const { id } = await activated(
        scheduled('0 9 * * *', {
          limits: 'limits: { concurrency: queue }',
          steps: '  hold: { action: wait, for: 1h }',
        }),
      );
      await w.runOf(id);
      await lookAt('2026-12-07T09:00:10Z');

      expect(await firing.pass()).toMatchObject({ fired: 1 });
      expect(await runsOf(id)).toHaveLength(2);
    });

    it('records the time the runs of the hour kept from firing — S-88', async () => {
      const { id } = await activated(
        scheduled('0 9 * * *', { limits: 'limits: { maxRunsPerHour: 1, concurrency: queue }' }),
      );
      clock.set(at('2026-12-07T08:30:00Z'));
      await w.runOf(id);
      await lookAt('2026-12-07T09:00:10Z');

      await firing.pass();
      expect((await rowOf(id))?.missed).toEqual([
        { at: '2026-12-07T09:00:00.000Z', reason: 'rate', skipped: 0 },
      ]);
    });

    it('carries the language of the activation — S-89', async () => {
      const created = await w
        .http()
        .post('/workflows')
        .set(w.auth())
        .send({ yaml: scheduled('0 9 * * *') })
        .expect(201);
      const id = created.body.id as string;
      await w
        .http()
        .post(`/workflows/${id}/activation`)
        .set(w.auth({ 'accept-language': 'pt-BR' }))
        .send({ version: 1, contentHash: created.body.latest.head.contentHash })
        .expect(200);
      await lookAt('2026-12-07T09:00:10Z');
      await firing.pass();

      expect((await runsOf(id))[0]?.locale).toBe('pt-BR');
    });

    it('fires a time the e2e wrote in the past, and skips one on a row unlooked for long — D-18', async () => {
      const { id } = await activated(scheduled('0 9 * * *'));
      clock.set(at('2026-12-07T08:10:00Z'));
      await w.query(
        sql`UPDATE workflow_schedules SET next_fire_at = ${at('2026-12-07T08:09:59Z')}, last_evaluated_at = ${at('2026-12-07T08:09:50Z')} WHERE workflow_id = ${id}`,
      );
      expect(await firing.pass()).toMatchObject({ fired: 1 });

      await w.query(
        sql`UPDATE workflow_schedules SET next_fire_at = ${at('2026-12-07T08:09:58Z')}, last_evaluated_at = ${at('2026-12-07T06:00:00Z')} WHERE workflow_id = ${id}`,
      );
      expect(await firing.pass()).toMatchObject({ missed: 1 });
      expect(await runsOf(id)).toHaveLength(1);
    });
  });

  describe('the schedule on the routes and the socket — B-14', () => {
    async function connect(): Promise<TestSocket> {
      const socket = await TestSocket.open(w.harness.url);
      open.push(socket);
      socket.send(
        commandFrame('connection.authenticate', {
          token: await w.identity.accessToken({ subject: SUBJECT }),
          locale: 'en',
          client: { kind: 'web', version: '0.0.0' },
        }),
      );
      await socket.next();
      return socket;
    }

    async function rescheduled(socket: TestSocket): Promise<Envelope> {
      for (;;) {
        const frame = await socket.next();
        if (
          frame.type === 'workflow.definitionChanged' &&
          frame.payload?.['change'] === 'rescheduled'
        ) {
          return frame;
        }
      }
    }

    it('says a fired time and a missed one to a watch of every run — S-91', async () => {
      const { id } = await activated(scheduled('0 9,10 * * *'));
      const socket = await connect();
      socket.send(commandFrame('workflow.watch', {}));
      await lookAt('2026-12-07T09:00:10Z');
      await firing.pass();

      const fired = await rescheduled(socket);
      expect(fired.payload).toMatchObject({
        workflowId: id,
        version: 1,
        schedule: {
          nextFireAt: '2026-12-07T10:00:00.000Z',
          lastFiredAt: '2026-12-07T09:00:00.000Z',
          missed: [],
        },
      });

      await w.http().put('/workflows/pause').set(w.auth()).send({ paused: true }).expect(200);
      await lookAt('2026-12-07T10:00:10Z');
      await firing.pass();
      const missed = await rescheduled(socket);
      expect(missed.payload?.['schedule']).toMatchObject({
        nextFireAt: null,
        missed: [{ at: '2026-12-07T10:00:00.000Z', reason: 'paused', skipped: 0 }],
      });
      expect((await detail(id))['schedule']).toEqual(missed.payload?.['schedule']);
    });

    it('keeps the newest twenty misses: the twenty-first takes the oldest out — S-92', async () => {
      const { id } = await activated(scheduled('0 9 * * *'));
      const old = Array.from({ length: 20 }, (_, index) => ({
        at: `2026-11-${String(20 - index).padStart(2, '0')}T09:00:00.000Z`,
        reason: 'paused',
        skipped: 0,
      }));
      await w.query(
        sql`UPDATE workflow_schedules SET missed = ${JSON.stringify(old)}::jsonb WHERE workflow_id = ${id}`,
      );
      await w.http().put('/workflows/pause').set(w.auth()).send({ paused: true }).expect(200);
      await lookAt('2026-12-07T09:00:10Z');
      await firing.pass();

      const missed = ((await detail(id))['schedule'] as { missed: { at: string }[] }).missed;
      expect(missed).toHaveLength(20);
      expect(missed[0]?.at).toBe('2026-12-07T09:00:00.000Z');
      expect(missed.at(-1)?.at).toBe('2026-11-02T09:00:00.000Z');
    });
  });

  it('keeps the trigger path the only way in — a schedule fact aimed elsewhere runs nothing', async () => {
    const { id } = await activated(scheduled('0 9 * * *'));
    const outcomes = await w.harness.app.get(WorkflowTriggers).onFact({
      on: 'schedule',
      eventId: 'schedule:other',
      userId: SUBJECT,
      depth: 0,
      workflowId: 'another-workflow',
      data: { firedAt: '2026-12-07T09:00:00.000Z' },
    });
    expect(outcomes).toEqual([]);
    expect(await runsOf(id)).toEqual([]);
  });
});
