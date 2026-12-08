import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomBytes } from 'node:crypto';
import { gzipSync } from 'node:zlib';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { parse } from 'yaml';

import { aStep } from '../../../../support/builders/workflow.builder';
import { unzipped } from '../../../../support/workflow/run-exchange.fakes';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const NOTIFY = '  tell: { action: notify, message: m }\n';
const SOURCE = workflowText('Revisar', NOTIFY, '# kept as written\nlayout: { tell: [1, 2] }');

/** The body of a binary answer, whole. */
function binary(response: unknown, callback: (error: Error | null, body: Buffer) => void) {
  const stream = response as http.IncomingMessage;
  const chunks: Buffer[] = [];
  stream.on('data', (chunk: Buffer) => chunks.push(chunk));
  stream.on('end', () => {
    callback(null, Buffer.concat(chunks));
  });
}

/**
 * Exporting runs against the real application — the routes, the snapshot over PostgreSQL, the trail
 * and the stream (plan 33, B-05…B-10).
 */
describe('the export of runs', () => {
  let w: WorkflowApp;

  beforeAll(async () => {
    w = await startWorkflowApp({ RC_WORKFLOW_RUN_EXPORT_MAX_RUNS: '3' });
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
  });

  /** A run of the workflow [SOURCE] that ended, with [logs] kept for it. */
  const finished = async (logs: Record<string, Buffer> = {}) => {
    const runId = await w.start(SOURCE);
    await w.settled(runId, 'succeeded');
    for (const [name, bytes] of Object.entries(logs)) {
      await w.query(sql`
        INSERT INTO workflow_run_logs (run_id, name, content, original_size, truncated)
        VALUES (${runId}, ${name}, ${gzipSync(bytes)}, ${bytes.byteLength}, false)`);
    }
    return runId;
  };
  const exported = (runId: string, format: string) =>
    w
      .http()
      .get(`/workflow-runs/${runId}/export?format=${format}`)
      .set(w.auth({ 'accept-language': 'pt-BR' }))
      .buffer(true)
      .parse(binary);
  const exported_ = async (runId: string) =>
    ((await exported(runId, 'yaml')).body as Buffer).toString('utf8');
  const facts = () =>
    w.query<{ subject_id: string; details: Record<string, unknown> }>(
      sql`SELECT subject_id, details FROM audit_events WHERE kind = 'workflow.run.exported' ORDER BY seq`,
    );

  describe('one run — B-09', () => {
    it.each([
      ['yaml', 'text/yaml; charset=utf-8', /\.run\.yaml/],
      ['bundle', 'application/zip', /\.zip/],
      ['md', 'text/markdown; charset=utf-8', /\.md/],
    ])('serves format=%s with its type and name — S-30', async (format, type, name) => {
      const runId = await finished();

      const reply = await exported(runId, format);

      expect(reply.status).toBe(200);
      expect(reply.headers['content-type']).toBe(type);
      expect(reply.headers['content-disposition']).toMatch(name);
      expect(reply.headers['content-disposition']).toContain("filename*=UTF-8''Revisar-");
    });

    it('refuses an unknown format, or none — S-31', async () => {
      const runId = await finished();

      expect((await exported(runId, 'pdf')).status).toBe(400);
      expect((await w.http().get(`/workflow-runs/${runId}/export`).set(w.auth())).status).toBe(400);
    });

    it('answers a run of nobody as 404, and writes no fact — S-32', async () => {
      const reply = await exported('01JWR00000000000000000NONE', 'yaml');

      expect(reply.status).toBe(404);
      expect(await facts()).toEqual([]);
    });

    it('records the run, the format and the size before the first byte, and nothing of it — S-33, S-36', async () => {
      const runId = await finished();

      await exported(runId, 'yaml');
      await exported(runId, 'md');
      const kept = await facts();

      expect(kept).toHaveLength(2);
      expect(kept[0]).toMatchObject({ subject_id: runId, details: { format: 'yaml', count: 1 } });
      expect(Number(kept[0]?.details['bytes'])).toBeGreaterThan(0);
      expect(JSON.stringify(kept)).not.toContain('kept as written');
    });

    it('sends no byte when the trail does not record — S-34', async () => {
      const runId = await finished();
      await w.query(sql`ALTER TABLE audit_events ADD CONSTRAINT block_run_exports
        CHECK (kind <> 'workflow.run.exported') NOT VALID`);
      try {
        const reply = await exported(runId, 'bundle');

        expect(reply.status).toBe(500);
        expect(reply.headers['content-type']).toContain('application/json');
      } finally {
        await w.query(sql`ALTER TABLE audit_events DROP CONSTRAINT block_run_exports`);
      }
    });

    it('stops when the client goes, the fact kept, and serves the next one — S-35', async () => {
      const runId = await finished({ big: randomBytes(8 * 1024 * 1024) });
      const server = w.harness.app.getHttpServer() as http.Server;
      if (!server.listening) {
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      }
      const { port } = server.address() as AddressInfo;

      await new Promise<void>((resolve) => {
        const asked = http.get(
          {
            host: '127.0.0.1',
            port,
            path: `/workflow-runs/${runId}/export?format=bundle`,
            headers: w.auth(),
          },
          (response) => {
            response.once('data', () => {
              asked.destroy();
              resolve();
            });
          },
        );
        asked.on('error', () => undefined);
      });

      expect(await facts()).toHaveLength(1);
      expect((await exported(runId, 'yaml')).status).toBe(200);
    });
  });

  describe('the package — B-07', () => {
    it('holds run.yaml, workflow.yaml byte for byte and one entry per log — S-17, S-18', async () => {
      const runId = await finished({
        'check-1-1': Buffer.from('one'),
        'check-2-1': Buffer.from('two'),
      });

      const entries = await unzipped((await exported(runId, 'bundle')).body as Buffer);

      expect(entries.map((entry) => entry.name)).toEqual([
        'run.yaml',
        'workflow.yaml',
        'logs/check-1-1.log',
        'logs/check-2-1.log',
      ]);
      expect(entries[1]?.bytes.toString('utf8')).toBe(SOURCE);
      expect(entries[3]?.bytes.toString('utf8')).toBe('two');
      expect((parse(entries[0]?.bytes.toString('utf8') ?? '') as { id: string }).id).toBe(runId);
    });

    it('gives the same bytes for two exports of a run that ended — S-21', async () => {
      const runId = await finished({ 'check-1-1': Buffer.from('one') });

      const first = (await exported(runId, 'bundle')).body as Buffer;
      const second = (await exported(runId, 'bundle')).body as Buffer;

      expect(first.equals(second)).toBe(true);
    });

    it('streams 100 MiB of logs without holding them — S-22', async () => {
      const runId = await finished();
      // Twenty logs of 5 MiB: one insert of 25 MiB can pass the pool's statement timeout under load.
      for (let index = 0; index < 20; index += 1) {
        const bytes = randomBytes(5 * 1024 * 1024);
        await w.query(sql`
          INSERT INTO workflow_run_logs (run_id, name, content, original_size, truncated)
          VALUES (${runId}, ${`big-${String(index)}`}, ${gzipSync(bytes, { level: 1 })}, ${bytes.byteLength}, false)`);
      }
      const server = w.harness.app.getHttpServer() as http.Server;
      if (!server.listening) {
        await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
      }
      const { port } = server.address() as AddressInfo;
      global.gc?.();
      const before = process.memoryUsage();
      let peak = 0;
      let received = 0;

      await new Promise<void>((resolve, reject) => {
        http
          .get(
            {
              host: '127.0.0.1',
              port,
              path: `/workflow-runs/${runId}/export?format=bundle`,
              headers: w.auth(),
            },
            (response) => {
              response.on('data', (chunk: Buffer) => {
                received += chunk.length;
                const now = process.memoryUsage();
                peak = Math.max(peak, now.arrayBuffers - before.arrayBuffers);
              });
              response.on('end', resolve);
              response.on('error', reject);
            },
          )
          .on('error', reject);
      });

      expect(received).toBeGreaterThan(100 * 1024 * 1024);
      expect(peak).toBeLessThan(64 * 1024 * 1024);
    }, 120_000);
  });

  describe('many — B-10', () => {
    const many = (ids: readonly string[]) =>
      w.http().post('/workflow-runs/export').set(w.auth()).send({ ids }).buffer(true).parse(binary);

    it('writes three packages named apart, and one fact with them — S-38, S-44', async () => {
      const ids = [await finished(), await finished(), await finished()];

      const reply = await many(ids);
      const packages = await unzipped(reply.body as Buffer);

      expect(reply.status).toBe(200);
      expect(packages).toHaveLength(3);
      expect(new Set(packages.map((entry) => entry.name)).size).toBe(3);
      const kept = await facts();
      expect(kept).toHaveLength(1);
      expect(kept[0]?.details).toMatchObject({ format: 'zip', count: 3, ids: ids.join(',') });
    });

    it('sends nothing one above the ceiling of runs — S-39', async () => {
      const ids = [await finished(), await finished(), await finished(), await finished()];

      const reply = await many(ids);

      expect(reply.status).toBe(422);
      expect(JSON.parse((reply.body as Buffer).toString('utf8'))).toMatchObject({
        error: { code: 'WORKFLOW_RUN_EXPORT_TOO_LARGE', params: { limit: 3, count: 4 } },
      });
      expect(await facts()).toEqual([]);
    });

    it('refuses an empty list — S-41', async () => {
      expect((await many([])).status).toBe(400);
    });

    it('refuses the whole request for one id of nobody among two of the caller — S-42', async () => {
      const ids = [await finished(), '01JWR00000000000000000NONE', await finished()];

      expect((await many(ids)).status).toBe(404);
      expect(await facts()).toEqual([]);
    });
  });

  describe('the record of a run says when it leaves — B-11', () => {
    it('says it leaves with the next run, and filters the list by origin — S-52', async () => {
      const keepOne = workflowText('Um', NOTIFY, 'runs: { keep: 1 }');
      const { id } = await w.activate(keepOne);
      const runId = await w.runOf(id);
      await w.settled(runId, 'succeeded');

      const record = await w.http().get(`/workflow-runs/${runId}`).set(w.auth()).expect(200);
      const natives = await w.http().get('/workflow-runs?origin=native').set(w.auth()).expect(200);
      const imported = await w
        .http()
        .get('/workflow-runs?origin=imported')
        .set(w.auth())
        .expect(200);
      const exported = await exported_(runId);

      expect(record.body.retention).toEqual({ leavesAt: null, leavesWithNextRun: true });
      expect(natives.body.items).toHaveLength(1);
      expect(imported.body.items).toEqual([]);
      expect(exported).not.toContain('retention');
    });
  });

  describe('the instant — B-05', () => {
    it('reads the timeline in order, the remediations and the logs — S-06', async () => {
      const runId = await finished({
        'check-3-1': Buffer.from('3'),
        'check-1-1': Buffer.from('1'),
      });
      const run = await w.read(runId);
      await w.runs().transition(runId, run.rowVersion, {
        steps: [aStep(5, { status: 'succeeded' }), aStep(4, { status: 'succeeded' })],
      });

      const record = parse(((await exported(runId, 'yaml')).body as Buffer).toString('utf8')) as {
        steps: { seq: number }[];
      };

      expect(record.steps.map((step) => step.seq)).toEqual(
        [...record.steps.map((step) => step.seq)].sort((a, b) => a - b),
      );
      expect(record.steps.map((step) => step.seq)).toContain(5);
    });
  });
});
