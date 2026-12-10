import { mkdtempSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { parse, stringify } from 'yaml';
import type { Envelope } from '@remote-claude/contracts';

import { SUBJECT } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { aRunRecord, aRecordStep } from '../../../../support/builders/run-record.builder';
import { rawZip } from '../../../../support/workflow/raw-zip';
import { unzipped } from '../../../../support/workflow/run-exchange.fakes';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const NOTIFY = '  tell: { action: notify, message: m }\n';
const SOURCE = workflowText('Revisar', NOTIFY);
const UPLOAD_LIMIT = 65_536;

/** The body of a binary answer, whole. */
function binary(response: unknown, callback: (error: Error | null, body: Buffer) => void) {
  const stream = response as NodeJS.ReadableStream;
  const chunks: Buffer[] = [];
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));
  stream.on('end', () => {
    callback(null, Buffer.concat(chunks));
  });
}

/** A package of [record] — with [workflow] as the version that ran — as another installation writes it. */
function packageOf(
  record: unknown,
  workflow: string | null = SOURCE,
  logs: Record<string, string> = {},
) {
  return rawZip([
    { name: 'run.yaml', data: Buffer.from(`# exported elsewhere\n${stringify(record)}`) },
    ...(workflow === null ? [] : [{ name: 'workflow.yaml', data: Buffer.from(workflow) }]),
    ...Object.entries(logs).map(([name, text]) => ({
      name: `logs/${name}.log`,
      data: Buffer.from(text),
    })),
  ]);
}

/**
 * Importing runs against the real application — the multipart route, the reading of hostile files,
 * the writing in PostgreSQL, the inert run and what it never reaches (plan 33, B-12…B-18).
 */
describe('the import of runs', () => {
  let w: WorkflowApp;
  const open: TestSocket[] = [];

  beforeAll(async () => {
    w = await startWorkflowApp({
      RC_WORKFLOW_RUN_IMPORT_MAX_UPLOAD_BYTES: String(UPLOAD_LIMIT),
      RC_WORKFLOW_RUN_LOG_MAX_BYTES: '4096',
    });
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
  });

  afterEach(() => {
    for (const socket of open.splice(0)) {
      socket.close();
    }
  });

  const importing = (bytes: Buffer, fileName = 'run.zip', preview = false) =>
    w
      .http()
      .post(`/workflow-runs/import${preview ? '?preview=true' : ''}`)
      .set(w.auth())
      .attach('file', bytes, fileName);
  const count = async (table: string) =>
    (await w.query<{ n: number }>(sql`SELECT count(*)::int AS n FROM ${sql.identifier(table)}`))[0]
      ?.n;

  describe('reading the file — B-12', () => {
    it('takes a package and a run alone by their content, whatever the extension — S-56', async () => {
      expect((await importing(packageOf(aRunRecord()), 'notes.txt', true)).status).toBe(200);
      expect(
        (await importing(Buffer.from(stringify(aRunRecord())), 'r.zip', true)).body.packages[0].run
          .originRunId,
      ).toBe(aRunRecord().id);
    });

    it('refuses an image — S-57', async () => {
      const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13]);

      expect((await importing(png, 'run.zip', true)).status).toBe(415);
    });

    it('reads up to the ceiling, and refuses one byte above — S-58', async () => {
      const text = `${stringify(aRunRecord())}#`;
      const at = Buffer.from(text.padEnd(UPLOAD_LIMIT, '#'));
      const over = Buffer.concat([at, Buffer.from('#')]);

      expect((await importing(at, 'r.run.yaml', true)).status).toBe(200);
      const refused = await importing(over, 'r.run.yaml', true);
      expect(refused.status).toBe(413);
      expect(refused.body.error.params).toMatchObject({ limit: UPLOAD_LIMIT });
    });

    it('refuses a request without the file — S-59', async () => {
      const reply = await w.http().post('/workflow-runs/import').set(w.auth()).field('other', 'x');

      expect(reply.status).toBe(400);
    });

    it('refuses an entry that leaves the package, saying the rule and the entry — S-60, S-70', async () => {
      const reply = await importing(
        rawZip([
          { name: 'run.yaml', data: Buffer.from('x') },
          { name: '../../etc/passwd', data: Buffer.from('root') },
        ]),
      );

      expect(reply.status).toBe(422);
      expect(reply.body.error).toMatchObject({
        code: 'WORKFLOW_RUN_IMPORT_REJECTED',
        details: [{ field: '../../etc/passwd', rule: 'parentPath' }],
      });
      expect(JSON.stringify(reply.body)).not.toContain('root');
    });
  });

  describe('the preview — B-14', () => {
    it('says the workflow, dates, state, counts, cost, size and warnings, and writes nothing — S-80, S-81', async () => {
      const before = {
        runs: await count('workflow_runs'),
        versions: await count('workflow_versions'),
      };
      // This worker's temporary folder, empty: whatever the request writes on disk lands here.
      const temporary = mkdtempSync(path.join(tmpdir(), 'run-import-'));
      const was = process.env['TMPDIR'];
      process.env['TMPDIR'] = temporary;

      const reply = await importing(
        packageOf(aRunRecord({ steps: [aRecordStep(1, { step: 'tell' })] }), SOURCE, {
          stray: 'x',
        }),
        'run.zip',
        true,
      );

      expect(reply.status).toBe(200);
      expect(reply.body.packages[0]).toMatchObject({
        fileName: 'run.zip',
        refused: null,
        run: {
          originRunId: aRunRecord().id,
          workflow: { name: 'Revisar', version: 2 },
          status: 'succeeded',
          counts: { steps: 1 },
          cost: { amount: '0.42' },
          warnings: [{ code: 'logUnreferenced', params: { log: 'stray' } }],
          existing: null,
        },
      });
      expect(await count('workflow_runs')).toBe(before.runs);
      expect(await count('workflow_versions')).toBe(before.versions);
      if (was === undefined) {
        delete process.env['TMPDIR'];
      } else {
        process.env['TMPDIR'] = was;
      }
      expect(readdirSync(temporary)).toEqual([]);
    });

    it('says the same package is here, and the same origin with other content — S-82, S-83', async () => {
      const created = (await importing(packageOf(aRunRecord())).expect(201)).body.results[0].created
        .runId;

      const same = await importing(packageOf(aRunRecord()), 'run.zip', true);
      const other = await importing(packageOf(aRunRecord({ summary: 'later' })), 'run.zip', true);

      expect(same.body.packages[0].run.existing).toEqual({
        relation: 'sameContent',
        runId: created,
      });
      expect(other.body.packages[0].run.existing).toEqual({
        relation: 'sameOrigin',
        runId: created,
      });
    });

    it('previews each package of a zip of three, one of them malicious — S-84', async () => {
      const many = rawZip([
        { name: 'a.zip', data: packageOf(aRunRecord({ id: 'a' })), method: 0 },
        {
          name: 'b.zip',
          data: rawZip([{ name: '/etc/passwd', data: Buffer.from('x') }]),
          method: 0,
        },
        { name: 'c.zip', data: packageOf(aRunRecord({ id: 'c' })), method: 0 },
      ]);

      const reply = await importing(many, 'runs.zip', true);

      expect(reply.status).toBe(200);
      expect(
        reply.body.packages.map(
          (p: { refused: { details: { rule: string }[] } | null }) =>
            p.refused?.details[0]?.rule ?? 'ok',
        ),
      ).toEqual(['ok', 'absolutePath', 'ok']);
    });
  });

  describe('writing — B-15', () => {
    it('creates a run of this installation, imported, with its origin, who and when — S-85', async () => {
      const reply = await importing(packageOf(aRunRecord()));
      const runId = reply.body.results[0].created.runId as string;

      const record = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);

      expect(reply.status).toBe(201);
      expect(runId).not.toBe(aRunRecord().id);
      expect(record.body).toMatchObject({
        id: runId,
        origin: 'imported',
        status: 'succeeded',
        imported: { originRunId: aRunRecord().id, importedBy: SUBJECT, fileName: 'run.zip' },
      });
    });

    it('keeps the batches of a run of plan 34, and their notes — plan 34, S-06', async () => {
      const handoff = {
        status: 'done' as const,
        summary: 'feito',
        filesChanged: [],
        decisionsTaken: [],
        remaining: [],
        openIssues: [],
        needsDecision: [],
      };
      const batch = {
        loop: 'each',
        loopSeq: 1,
        index: 0,
        label: 'fase 1',
        labelOrigin: 'user' as const,
        status: 'done' as const,
        attempts: 1,
        visits: 2,
        startedAt: '2026-12-07T10:00:00.000Z',
        finishedAt: '2026-12-07T10:05:00.000Z',
        handoff,
        verification: { passed: true, exitCode: 0, summary: 'ok' },
        commit: null,
      };
      const reply = await importing(
        packageOf(
          aRunRecord({
            id: 'batched',
            items: [
              batch,
              {
                ...batch,
                index: 1,
                startedAt: null,
                finishedAt: null,
                handoff: null,
                verification: null,
                status: 'pending',
              },
            ],
          }),
        ),
      ).expect(201);
      const runId = reply.body.results[0].created.runId as string;

      const record = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);

      expect(record.body.items).toEqual([
        batch,
        expect.objectContaining({ index: 1, status: 'pending', handoff: null, startedAt: null }),
      ]);
      expect((await w.read(runId)).items[0]?.value).toBe('fase 1');
    });

    it('reuses a version of the user with the same text, and writes a loose one otherwise — S-86, S-87', async () => {
      const mine = await w
        .http()
        .post('/workflows')
        .set(w.auth())
        .send({ yaml: SOURCE })
        .expect(201);

      const reused = (await importing(packageOf(aRunRecord({ id: 'reused' }))).expect(201)).body
        .results[0].created.runId;
      const loose = (
        await importing(
          packageOf(aRunRecord({ id: 'loose' }), workflowText('Outro', NOTIFY)),
        ).expect(201)
      ).body.results[0].created.runId;

      expect(
        (
          await w
            .http()
            .get(`/workflow-runs/${reused as string}`)
            .set(w.auth())
        ).body.workflow.id,
      ).toBe(mine.body.id);
      const looseRun = await w.read(loose as string);
      expect(looseRun.workflowId).toBeNull();
      const list = await w.http().get('/workflows').set(w.auth()).expect(200);
      expect(JSON.stringify(list.body)).not.toContain('Outro');
      await w
        .http()
        .post(`/workflows/${looseRun.versionId}/activation`)
        .set(w.auth())
        .send({ version: 1, contentHash: 'x' })
        .expect(404);
    });

    it('brings a decision open at the origin as open, with who decided as text — S-88', async () => {
      const record = aRunRecord({
        counts: { steps: 1, decisions: 2, remediations: 1, errors: 0 },
        remediations: [
          {
            at: '2026-12-07T10:02:00.000Z',
            errorSeq: null,
            action: 'pause',
            text: null,
            by: 'Ana',
            from: 'web',
            outcome: 'applied',
          },
        ],
        decisions: [
          {
            id: 'o1',
            seq: 1,
            step: 'review',
            title: 'Still open?',
            status: 'open',
            answers: null,
            by: null,
            from: null,
            at: null,
          },
          {
            id: 'o2',
            seq: 1,
            step: 'review',
            title: 'Done?',
            status: 'answered',
            answers: [{ questionId: 'q1', selected: ['yes'] }],
            by: 'user',
            from: 'web',
            at: '2026-12-07T10:03:00.000Z',
          },
        ],
      });
      const runId = (await importing(packageOf(record)).expect(201)).body.results[0].created
        .runId as string;

      const read = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);

      expect(read.body.remediations).toEqual([
        expect.objectContaining({ action: 'pause', by: 'Ana' }),
      ]);
      expect(read.body.decisions[1].answers).toEqual([{ questionId: 'q1', selected: ['yes'] }]);
      expect(
        read.body.decisions.map((d: { title: string; status: string; by: string | null }) => [
          d.title,
          d.status,
          d.by,
        ]),
      ).toEqual([
        ['Still open?', 'open', null],
        ['Done?', 'answered', 'user'],
      ]);
    });

    it('keeps a run in course as it came: where it was, its batch — and one with no step yet', async () => {
      const running = aRunRecord({
        id: 'in-course',
        status: 'running',
        finishedAt: null,
        position: {
          step: 'build',
          seq: 1,
          item: null,
          attempt: 1,
          since: '2026-12-07T10:00:00.000Z',
        },
        steps: [
          aRecordStep(1, { step: 'build', status: 'running', item: { index: 0, value: 'fase 1' } }),
        ],
      });
      const empty = aRunRecord({
        id: 'empty',
        status: 'queued',
        steps: [],
        counts: { steps: 0, decisions: 0, remediations: 0, errors: 0 },
      });

      const runId = (await importing(packageOf(running)).expect(201)).body.results[0].created
        .runId as string;
      await importing(packageOf(empty)).expect(201);
      const read = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);

      expect(read.body.position).toMatchObject({ step: 'build' });
      expect(read.body.steps[0].item).toEqual({ index: 0, value: 'fase 1' });
    });

    it('undoes the whole package when a part fails — S-89', async () => {
      await w.query(sql`
        CREATE OR REPLACE FUNCTION refuse_log() RETURNS trigger AS $$ BEGIN RAISE EXCEPTION 'refused'; END $$ LANGUAGE plpgsql`);
      await w.query(
        sql`CREATE TRIGGER refuse_log BEFORE INSERT ON workflow_run_logs FOR EACH ROW EXECUTE FUNCTION refuse_log()`,
      );
      try {
        const record = aRunRecord({
          steps: [
            aRecordStep(1, {
              status: 'failed',
              error: {
                kind: 'timeout',
                messageKey: 'm',
                params: {},
                details: null,
                log: 'check-1-1',
                diagnosis: null,
                remediations: ['stop'],
                open: false,
              },
            }),
          ],
        });

        expect(
          (
            await importing(
              packageOf(record, workflowText('Unico', NOTIFY), { 'check-1-1': 'log' }),
            )
          ).status,
        ).toBe(500);
        expect(await count('workflow_runs')).toBe(0);
        expect(await count('workflow_versions')).toBe(0);
      } finally {
        await w.query(sql`DROP TRIGGER refuse_log ON workflow_run_logs`);
      }
    });

    it('refuses the same package confirmed again, naming the run that has it — S-90', async () => {
      const first = await importing(packageOf(aRunRecord())).expect(201);

      const again = await importing(packageOf(aRunRecord()));

      expect(again.status).toBe(409);
      expect(again.body.error).toMatchObject({
        code: 'WORKFLOW_RUN_ALREADY_IMPORTED',
        params: { runId: first.body.results[0].created.runId },
      });
    });

    it('goes and comes back the same: the record but its import fields, the version byte for byte — S-92', async () => {
      const runId = await w.start(SOURCE);
      await w.settled(runId, 'succeeded');
      const exported = async (id: string) =>
        unzipped(
          (
            await w
              .http()
              .get(`/workflow-runs/${id}/export?format=bundle`)
              .set(w.auth())
              .buffer(true)
              .parse(binary)
          ).body as Buffer,
        );
      const first = await exported(runId);
      await w.query(sql`DELETE FROM workflow_runs WHERE id = ${runId}`);

      const backReply = await importing(
        rawZip(first.map((entry) => ({ name: entry.name, data: entry.bytes }))),
        'run.zip',
        true,
      );
      if (backReply.status !== 200) {
        throw new Error(JSON.stringify(backReply.body));
      }
      const back = (
        await importing(
          rawZip(first.map((entry) => ({ name: entry.name, data: entry.bytes }))),
        ).expect(201)
      ).body.results[0].created.runId as string;
      const second = await exported(back);

      const record = (entries: typeof first) => {
        const value = parse(entries[0]?.bytes.toString('utf8') ?? '') as Record<string, unknown>;
        // What importing changes — the id here, the origin, where it came from, its workflow here.
        const kept = Object.fromEntries(
          Object.entries(value).filter(([key]) => !['id', 'origin', 'imported'].includes(key)),
        );
        return { ...kept, workflow: { ...(value['workflow'] as object), id: null } };
      };
      expect(record(second)).toEqual(record(first));
      expect(second[1]?.bytes.equals(first[1]?.bytes ?? Buffer.alloc(0))).toBe(true);
    });

    it('writes one run when the same package is confirmed twice at once — S-93', async () => {
      const replies = await Promise.all([
        importing(packageOf(aRunRecord())),
        importing(packageOf(aRunRecord())),
      ]);

      expect(replies.map((reply) => reply.status).sort()).toEqual([201, 409]);
      expect(await count('workflow_runs')).toBe(1);
    });

    it('writes one loose version for two packages of it imported at once — S-94', async () => {
      const text = workflowText('Avulso', NOTIFY);

      await Promise.all([
        importing(packageOf(aRunRecord({ id: 'x1' }), text)).expect(201),
        importing(packageOf(aRunRecord({ id: 'x2' }), text)).expect(201),
      ]);

      expect(await count('workflow_versions')).toBe(1);
      expect(await count('workflow_runs')).toBe(2);
    });

    it('writes the good packages of a zip of three, saying which was refused — S-95', async () => {
      const many = rawZip([
        { name: 'a.zip', data: packageOf(aRunRecord({ id: 'a' })), method: 0 },
        {
          name: 'b.zip',
          data: packageOf({ ...aRunRecord({ id: 'b' }), format: 'remote-claude/run@7' }),
          method: 0,
        },
        { name: 'c.zip', data: packageOf(aRunRecord({ id: 'c' })), method: 0 },
      ]);

      const reply = await importing(many, 'runs.zip');

      expect(reply.status).toBe(201);
      expect(
        reply.body.results.map(
          (r: { created: unknown; refused: { code: string } | null }) =>
            r.refused?.code ?? 'created',
        ),
      ).toEqual(['created', 'WORKFLOW_RUN_IMPORT_UNSUPPORTED', 'created']);
      expect(await count('workflow_runs')).toBe(2);
    });

    it('records the fact without content, and tells the owner’s watch only — S-96', async () => {
      const connect = async (subject = SUBJECT) => {
        const socket = await TestSocket.open(w.harness.url);
        open.push(socket);
        socket.send(
          commandFrame('connection.authenticate', {
            token: await w.identity.accessToken({ subject }),
            locale: 'en',
            client: { kind: 'web', version: '0.0.0' },
          }),
        );
        await socket.next();
        socket.send(commandFrame('workflow.watch', {}));
        for (;;) {
          if ((await socket.next()).type === 'workflow.watching') {
            return socket;
          }
        }
      };
      const mine = await connect();
      const theirs = await connect('auth|someone-else');

      const runId = (await importing(packageOf(aRunRecord())).expect(201)).body.results[0].created
        .runId;
      let heard: Envelope;
      do {
        heard = await mine.next();
      } while (heard.type !== 'workflow.runImported');

      expect(heard.payload).toMatchObject({ run: { id: runId, origin: 'imported' } });
      theirs.send(commandFrame('workflow.unwatch', { watchId: 'nothing' }));
      expect((await theirs.next()).type).toBe('command.accepted');
      const facts = await w.query<{ details: Record<string, unknown> }>(
        sql`SELECT details FROM audit_events WHERE kind = 'workflow.run.imported'`,
      );
      expect(facts).toHaveLength(1);
      expect(JSON.stringify(facts)).not.toContain('All done');
    });
  });

  describe('the imported run is inert — B-16', () => {
    const imported = async (overrides = {}) =>
      (await importing(packageOf(aRunRecord(overrides))).expect(201)).body.results[0].created
        .runId as string;

    it.each(['pause', 'resume', 'stop', 'abort', 'continue'])(
      'refuses %s — S-97',
      async (control) => {
        const runId = await imported({ status: 'running' });

        const reply = await w
          .http()
          .post(`/workflow-runs/${runId}/${control}`)
          .set(w.auth())
          .send({});

        expect(reply.status).toBe(409);
        expect(reply.body.error.code).toBe('WORKFLOW_RUN_IMPORTED');
      },
    );

    it('refuses guidance, a remediation and new limits — S-97, S-98', async () => {
      const runId = await imported({ status: 'running' });

      for (const [route, body] of [
        ['guidance', { text: 'go', target: 'current' }],
        ['remediations', { error: 1, action: 'retry' }],
      ] as const) {
        expect(
          (await w.http().post(`/workflow-runs/${runId}/${route}`).set(w.auth()).send(body)).body
            .error?.code,
        ).toBe('WORKFLOW_RUN_IMPORTED');
      }
      expect(
        (
          await w
            .http()
            .patch(`/workflow-runs/${runId}/limits`)
            .set(w.auth())
            .send({ maxSessions: 9 })
        ).body.error?.code,
      ).toBe('WORKFLOW_RUN_IMPORTED');
    });

    it('is never taken from the queue, not even after a restart — S-99', async () => {
      const runId = await imported({ status: 'queued', startedAt: null, finishedAt: null });

      await w.harness.app
        .get((await import('@application/workflow')).WorkflowBootRecovery)
        .recover();
      await new Promise((resolve) => setTimeout(resolve, 500));

      expect((await w.read(runId)).status).toBe('queued');
    });

    it('keeps its open decision out of the box, its reminders and its answers — S-100, S-101, S-102', async () => {
      const runId = await imported({
        counts: { steps: 1, decisions: 1, remediations: 0, errors: 0 },
        decisions: [
          {
            id: 'o1',
            seq: 1,
            step: 'review',
            title: 'Open there',
            status: 'open',
            answers: null,
            by: null,
            from: null,
            at: null,
          },
        ],
      });
      const [decision] = await w.query<{ id: string }>(
        sql`SELECT decision_id AS id FROM workflow_run_decisions WHERE run_id = ${runId}`,
      );

      const box = await w.http().get('/decisions?status=open').set(w.auth()).expect(200);
      const answer = await w
        .http()
        .post(`/decisions/${decision?.id ?? ''}/answer`)
        .set(w.auth())
        .send({ answers: [{ questionId: 'q1', selected: ['yes'] }] });

      expect(JSON.stringify(box.body)).not.toContain('Open there');
      expect(answer.status).toBe(409);
      expect(answer.body.error.code).toBe('WORKFLOW_RUN_IMPORTED');
    });

    it('starts no workflow that waits for a run to finish — S-103', async () => {
      await w.activate(
        workflowText('Depois', NOTIFY).replace(
          'trigger: { on: manual }',
          'trigger: { on: workflow.runFinished }',
        ),
      );

      await imported();
      await new Promise((resolve) => setTimeout(resolve, 500));

      expect(await count('workflow_runs')).toBe(1);
    });
  });

  describe('usage — B-16', () => {
    it('counts nothing for an imported run: its cost was counted at the origin — S-104', async () => {
      const summary = () => w.http().get('/usage/summary').set(w.auth()).expect(200);
      const before = (await summary()).body;

      await importing(
        packageOf(aRunRecord({ cost: { amount: '21.40', unit: 'usd', budget: null } })),
      ).expect(201);

      expect((await summary()).body).toEqual(before);
    });
  });

  describe('the conversation of the origin — B-17', () => {
    it('is not available when this installation does not have it — S-106', async () => {
      const runId = (
        await importing(
          packageOf(
            aRunRecord({
              steps: [
                aRecordStep(1, {
                  session: {
                    id: 's1',
                    conversation: { engine: 'claude', id: '00000000-0000-4000-8000-000000000000' },
                    title: 'T',
                  },
                }),
              ],
            }),
          ),
        ).expect(201)
      ).body.results[0].created.runId as string;

      const read = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);

      expect(read.body.steps[0].session).toMatchObject({ title: 'T', available: false });
    });
  });

  describe('the diagnostic — B-18', () => {
    it('lists a refused import with when, its code and its size, never its content — S-108', async () => {
      await importing(rawZip([{ name: 'secret.txt', data: Buffer.from('TOKEN=abc') }]));

      const health = await w.http().get('/diagnostics/health').set(w.auth()).expect(200);
      const workflows = (
        health.body.items as { id: string; details?: Record<string, unknown> }[]
      ).find((item) => item.id === 'workflows');

      expect(JSON.stringify(workflows)).toContain('WORKFLOW_RUN_IMPORT_REJECTED');
      expect(JSON.stringify(health.body)).not.toContain('abc');
    });
  });
});
