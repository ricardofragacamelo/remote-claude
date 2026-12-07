import { readFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import { parse } from 'yaml';
import { ZipFile } from 'yazl';

import { ZipWorkflowArchives } from '@adapter/outbound/workflow/zip.workflow-archives';
import { aStep } from '../../../../support/builders/workflow.builder';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const NOTIFY = '  tell: { action: notify, message: m }\n';

/** A zip of [files], as somebody else's tool might write it. */
function zipOf(files: Record<string, Buffer>): Promise<Buffer> {
  const zip = new ZipFile();
  for (const [name, bytes] of Object.entries(files)) {
    zip.addBuffer(bytes, name);
  }
  zip.end();
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    zip.outputStream.on('end', () => resolve(Buffer.concat(chunks)));
  });
}

/**
 * The exchange of workflows against the real application — the routes, the `files` module over a
 * real folder, the multipart of an upload, the trail and the diagnostic (plan 32, B-31…B-34).
 */
describe('the exchange of workflows', () => {
  let w: WorkflowApp;

  beforeAll(async () => {
    w = await startWorkflowApp();
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    await w.reset();
  });

  const created = async (name: string, steps = NOTIFY) => {
    const reply = await w
      .http()
      .post('/workflows')
      .set(w.auth())
      .send({ yaml: workflowText(name, steps) });
    return reply.body.id as string;
  };
  const importing = (preview = false) =>
    w
      .http()
      .post(`/workflows/import${preview ? '?preview=true' : ''}`)
      .set(w.auth());
  const trail = (kind: string) =>
    w.query<{ details: Record<string, unknown> }>(
      sql`SELECT details FROM audit_events WHERE kind = ${kind}`,
    );

  describe('the record as text — B-31', () => {
    it('serves run@1 text, 500 steps in order and in under a second — S-160', async () => {
      const runId = await w.start(workflowText('Longa', NOTIFY));
      const run = await w.settled(runId, 'succeeded');
      const steps = Array.from({ length: 500 }, (_, index) =>
        aStep(index + 2, {
          step: 'tell',
          status: 'succeeded',
          startedAt: run.createdAt,
          finishedAt: run.createdAt,
        }),
      );
      await w.runs().transition(runId, run.rowVersion, { steps });

      const started = performance.now();
      const reply = await w.http().get(`/workflow-runs/${runId}/text`).set(w.auth()).expect(200);
      const elapsed = performance.now() - started;

      expect(reply.headers['content-type']).toContain('text/yaml');
      const seqs = (parse(reply.text as string) as { steps: { seq: number }[] }).steps.map(
        (step) => step.seq,
      );
      expect(seqs).toHaveLength(501);
      expect(seqs).toEqual([...seqs].sort((a, b) => a - b));
      expect(elapsed).toBeLessThan(1_000);
      await w.http().get('/workflow-runs/01JDS0000000000000000NONE/text').set(w.auth()).expect(404);
    });

    it('reads a run before or after a transition, never half of it — S-161', async () => {
      const runId = await w.start(workflowText('Meio', NOTIFY));
      const run = await w.settled(runId, 'succeeded');
      const write = w.runs().transition(runId, run.rowVersion, {
        summary: 'depois',
        steps: [aStep(2, { step: 'tell', status: 'succeeded' })],
      });
      const texts = await Promise.all(
        Array.from({ length: 5 }, () => w.http().get(`/workflow-runs/${runId}/text`).set(w.auth())),
      );
      await write;

      for (const reply of texts) {
        const record = parse(reply.text as string) as { summary: string | null; steps: unknown[] };
        expect(record.summary === 'depois').toBe(record.steps.length === 2);
      }
    });
  });

  describe('exporting — B-32', () => {
    it('gives <name>.yaml, the active version byte for byte; ?version= one; the latest without one — S-163, S-164', async () => {
      const { id, hash } = await w.activate(workflowText('Exporta', NOTIFY));
      expect(hash).toMatch(/^sha256:/);
      await w
        .http()
        .put(`/workflows/${id}`)
        .set(w.auth({ 'if-match': '1' }))
        .send({ yaml: workflowText('Exporta', '  tell: { action: notify, message: dois }\n') })
        .expect(200);

      const active = await w.http().get(`/workflows/${id}/export`).set(w.auth()).expect(200);
      expect(active.headers['content-disposition']).toContain('Exporta.yaml');
      expect(active.text).toBe(workflowText('Exporta', NOTIFY));
      const second = await w
        .http()
        .get(`/workflows/${id}/export?version=2`)
        .set(w.auth())
        .expect(200);
      expect(second.text).toContain('message: dois');

      await w.http().delete(`/workflows/${id}/activation`).set(w.auth()).expect(204);
      const latest = await w.http().get(`/workflows/${id}/export`).set(w.auth()).expect(200);
      expect(latest.text).toContain('message: dois');
      await w.http().get(`/workflows/${id}/export?version=0`).set(w.auth()).expect(400);
    });

    it('zips many, two of one name with a suffix — S-165', async () => {
      const ids = [await created('Igual'), await created('Igual'), await created('Outro')];
      const reply = await w
        .http()
        .post('/workflows/export')
        .set(w.auth())
        .send({ ids })
        .buffer(true)
        .parse((response, done) => {
          const chunks: Buffer[] = [];
          response.on('data', (chunk: Buffer) => chunks.push(chunk));
          response.on('end', () => done(null, Buffer.concat(chunks)));
        })
        .expect(200);
      const entries = await new ZipWorkflowArchives().unzip(new Uint8Array(reply.body as Buffer), {
        entries: 10,
        unzippedBytes: 1_000_000,
      });

      expect(reply.headers['content-type']).toBe('application/zip');
      expect(entries.map((entry) => entry.name).sort()).toEqual([
        'Igual (2).yaml',
        'Igual.yaml',
        'Outro.yaml',
      ]);
    });

    it('writes into an allowed folder, refuses outside it, and never over a file without its version — S-166, S-167', async () => {
      const id = await created('Pasta');
      const to = (body: Record<string, unknown>) =>
        w.http().post(`/workflows/${id}/export-to`).set(w.auth()).send(body);

      const written = await to({ workspace: w.root, path: 'wf/pasta.yaml' }).expect(201);
      expect(readFileSync(path.join(w.root, 'wf/pasta.yaml'), 'utf8')).toBe(
        workflowText('Pasta', NOTIFY),
      );
      await to({ workspace: '/etc', path: 'pasta.yaml' }).expect(403);

      const clash = await to({ workspace: w.root, path: 'wf/pasta.yaml' }).expect(409);
      expect(clash.body).toMatchObject({ error: { code: 'FILE_EXISTS' } });
      await to({
        workspace: w.root,
        path: 'wf/pasta.yaml',
        ifMatch: written.body.etag as string,
      }).expect(201);
      expect((await trail('workflow.exported')).map((row) => row.details['format'])).toEqual([
        'folder',
        'folder',
      ]);
    });

    it('imports back what it exported as no new version — S-168', async () => {
      const id = await created('Volta');
      const exported = await w.http().get(`/workflows/${id}/export`).set(w.auth()).expect(200);
      const reply = await importing()
        .send({ yaml: exported.text, fileName: 'Volta.yaml', targets: { 'Volta.yaml': id } })
        .expect(201);

      expect(reply.body.imported).toEqual([
        {
          fileName: 'Volta.yaml',
          workflowId: id,
          version: 1,
          created: false,
          unchanged: true,
          valid: true,
        },
      ]);
    });
  });

  describe('importing — B-33', () => {
    it('previews without saving, with the destination of the same name — S-169, S-172', async () => {
      const id = await created('Existe');
      const reply = await importing(true)
        .send({ yaml: workflowText('Existe', '  tell: { action: notify, message: novo }\n') })
        .expect(200);

      expect(reply.body.files).toEqual([
        {
          fileName: 'workflow.yaml',
          name: 'Existe',
          check: expect.objectContaining({ valid: true }),
          suggested: { workflowId: id, name: 'Existe' },
          sameAsLatest: false,
        },
      ]);
      const none = await importing(true)
        .send({ yaml: workflowText('Ninguem', NOTIFY) })
        .expect(200);
      expect(none.body.files[0].suggested).toBeNull();
      expect((await w.http().get('/workflows').set(w.auth())).body.items).toHaveLength(1);
    });

    it('saves a new workflow inactive, and a new version of an active one keeping it active — S-170, S-171', async () => {
      const { id } = await w.activate(workflowText('Ativo', NOTIFY));
      const fresh = await importing()
        .send({ yaml: workflowText('Fresco', NOTIFY), fileName: 'fresco.yaml' })
        .expect(201);
      const over = await importing()
        .send({
          yaml: workflowText('Ativo', '  tell: { action: notify, message: outra }\n'),
          fileName: 'ativo.yaml',
        })
        .expect(201);

      expect(fresh.body.imported[0]).toMatchObject({ created: true, version: 1 });
      const freshDetail = await w
        .http()
        .get(`/workflows/${String(fresh.body.imported[0].workflowId)}`)
        .set(w.auth());
      expect(freshDetail.body.active).toBeNull();
      expect(over.body.imported[0]).toMatchObject({ workflowId: id, version: 2, created: false });
      const detail = await w.http().get(`/workflows/${id}`).set(w.auth());
      expect(detail.body.active.version).toBe(1);
    });

    it('reads a paste, an upload and a file of a folder alike — S-173', async () => {
      const text = workflowText('Igual', NOTIFY);
      const pasted = await importing(true).send({ yaml: text, fileName: 'igual.yaml' }).expect(200);
      const uploaded = await importing(true)
        .attach('file', Buffer.from(text), 'igual.yaml')
        .expect(200);
      await w
        .http()
        .post(`/workflows/${await created('Pasta')}/export-to`)
        .set(w.auth())
        .send({ workspace: w.root, path: 'igual.yaml' });
      const fromFolder = await w
        .http()
        .post('/workflows/import?preview=true')
        .set(w.auth())
        .send({ workspace: w.root, path: 'igual.yaml' })
        .expect(200);

      expect(uploaded.body).toEqual(pasted.body);
      expect(fromFolder.body.files[0].check).toEqual(pasted.body.files[0].check);
    });

    it('imports the three workflows of a zip, the invalid one marked — S-174', async () => {
      const zip = await zipOf({
        'a.yaml': Buffer.from(workflowText('A', NOTIFY)),
        'b.yaml': Buffer.from(workflowText('B', NOTIFY)),
        'c.yaml': Buffer.from(workflowText('C', '  tell: { action: nada }\n')),
      });
      const reply = await importing()
        .attach('file', zip, 'pack.zip')
        .field('targets', '{}')
        .expect(201);

      expect(reply.body.imported.map((one: { valid: boolean }) => one.valid)).toEqual([
        true,
        true,
        false,
      ]);
      expect((await trail('workflow.imported'))[0]?.details).toMatchObject({
        from: 'upload',
        files: 3,
        invalid: 1,
      });
    });

    it('accepts a .yaml at its ceiling and refuses one byte more — S-175', async () => {
      const head = workflowText('Grande', NOTIFY);
      const exact = Buffer.from(`${head}#${'x'.repeat(262_144 - head.length - 2)}\n`);
      expect(exact.byteLength).toBe(262_144);

      await importing(true).attach('file', exact, 'grande.yaml').expect(200);
      const over = await importing(true)
        .attach('file', Buffer.concat([exact, Buffer.from('x')]), 'grande.yaml')
        .expect(413);
      expect(over.body).toMatchObject({ error: { code: 'PAYLOAD_TOO_LARGE' } });
    });

    it('refuses a zip that expands past 8 MiB, small as it is, saving nothing — S-176', async () => {
      const bomb = await zipOf({ 'grande.yaml': Buffer.alloc(9 * 1_024 * 1_024, 32) });
      expect(bomb.byteLength).toBeLessThan(64 * 1_024);

      await importing().attach('file', bomb, 'bomba.zip').expect(413);
      expect((await w.http().get('/workflows').set(w.auth())).body.items).toEqual([]);
    });

    it('refuses the whole zip for an entry with .. — S-177', async () => {
      const zip = await zipOf({ 'aa/x.yaml': Buffer.from(workflowText('X', NOTIFY)) });
      const crafted = Buffer.from(
        zip.toString('latin1').replaceAll('aa/x.yaml', '../x.yaml'),
        'latin1',
      );
      const reply = await importing().attach('file', crafted, 'mal.zip').expect(422);

      expect(reply.body).toMatchObject({
        error: { code: 'WORKFLOW_IMPORT_UNSUPPORTED', params: { reason: 'unsafeEntry' } },
      });
    });

    it('says why a file is no workflow — S-179 — and refuses another type — S-180', async () => {
      for (const [yaml, reason] of [
        ['a: [', 'notYaml'],
        ['format: outra-coisa\nname: x\n', 'unknownFormat'],
        ['format: remote-claude/workflow@9\nname: x\n', 'futureFormat'],
      ]) {
        const reply = await importing().send({ yaml }).expect(422);
        expect(reply.body).toMatchObject({ error: { params: { reason } } });
      }
      const pdf = await importing().attach('file', Buffer.from('%PDF-1.7'), 'spec.pdf').expect(415);
      expect(pdf.body).toMatchObject({ error: { code: 'UNSUPPORTED_MEDIA_TYPE' } });
      await importing().send({ nothing: true }).expect(400);
      await importing().field('targets', '{}').expect(400);
      await importing()
        .attach('file', Buffer.from(workflowText('T', NOTIFY)), 't.yaml')
        .field('targets', 'nope')
        .expect(400);
      await importing()
        .attach('file', Buffer.from(workflowText('T', NOTIFY)), 't.yaml')
        .field('targets', '{"t.yaml": 3}')
        .expect(400);
    });

    it('saves invalid, marked, what this installation cannot run — S-181', async () => {
      const text = workflowText(
        'Fora',
        '  work:\n    action: session.start\n    workspace: /fora/da/lista\n    engine: motor-nenhum\n    prompt: p\n    permissions: ask-human\n',
      );
      const preview = await importing(true).send({ yaml: text }).expect(200);
      const errors = preview.body.files[0].check.errors as { messageKey: string }[];
      expect(errors.map((error) => error.messageKey)).toEqual(
        expect.arrayContaining([
          'workflow.error.workspaceNotAllowed',
          'workflow.error.engineUnknown',
        ]),
      );

      const saved = await importing().send({ yaml: text }).expect(201);
      expect(saved.body.imported[0]).toMatchObject({ created: true, valid: false });
    });

    it('imports the same file twice over one destination once — S-182', async () => {
      const text = workflowText('Duas', NOTIFY);
      const first = await importing().send({ yaml: text, fileName: 'duas.yaml' }).expect(201);
      const second = await importing().send({ yaml: text, fileName: 'duas.yaml' }).expect(201);

      expect(second.body.imported[0]).toMatchObject({
        workflowId: first.body.imported[0].workflowId,
        version: 1,
        unchanged: true,
      });
    });
  });

  describe('the exchange in the trail — B-34', () => {
    it('keeps each export and import, and each refusal with why, in the trail and the diagnostic — S-183, S-184', async () => {
      const id = await created('Trilha');
      await w.http().get(`/workflows/${id}/export`).set(w.auth()).expect(200);
      await importing()
        .send({ yaml: workflowText('Trilha', NOTIFY), fileName: 'trilha.yaml' })
        .expect(201);
      await importing().send({ yaml: 'a: [', fileName: 'quebrado.yaml' }).expect(422);

      expect((await trail('workflow.exported'))[0]?.details).toMatchObject({
        format: 'yaml',
        count: 1,
      });
      expect((await trail('workflow.imported'))[0]?.details).toMatchObject({
        from: 'text',
        files: 1,
        unchanged: 1,
      });
      expect((await trail('workflow.importRefused'))[0]?.details).toEqual({
        from: 'text',
        reason: 'notYaml',
      });

      const checked = await w
        .http()
        .post('/diagnostics/health/run')
        .set(w.auth())
        .send({ checks: ['workflows'] })
        .expect(200);
      const item = (checked.body.items as { id: string; details: Record<string, unknown> }[]).find(
        (one) => one.id === 'workflows',
      );
      // Newest first: the refusal of this test, before those the earlier ones left.
      expect((item?.details['refusedImports'] as unknown[] | undefined)?.[0]).toMatchObject({
        from: 'text',
        reason: 'notYaml',
      });
    });
  });
});
