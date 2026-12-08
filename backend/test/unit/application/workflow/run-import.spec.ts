import { describe, expect, it } from 'vitest';
import { stringify } from 'yaml';

import { AjvRunSchema } from '@adapter/outbound/workflow/ajv-run.schema';
import { YauzlRunArchiveReader } from '@adapter/outbound/workflow/yauzl.run-archive-reader';
import { coherenceIssues, recordHashOf, RunImport } from '@application/workflow';
import type {
  ImportedRunDraft,
  ImportSaved,
  RunImportLimits,
  RunImportStore,
  StoredRunHead,
  WorkflowTrailEntry,
} from '@application/workflow';
import {
  WorkflowRunAlreadyImportedError,
  WorkflowRunImportRejectedError,
  WorkflowRunImportUnsupportedError,
} from '@domain/workflow';
import { aRecordStep, aRunRecord } from '../../../support/builders/run-record.builder';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { rawZip } from '../../../support/workflow/raw-zip';
import { triggerHarness } from '../../../support/workflow/trigger-harness';

const LIMITS: RunImportLimits = {
  uploadBytes: 1_000_000,
  entryBytes: 500_000,
  unzippedBytes: 2_000_000,
  entries: 100,
  ratio: 1_000,
  logBytes: 200,
};

const WORKFLOW = `format: remote-claude/workflow@1
name: Revisar
trigger: { on: manual }
steps:
  review: { action: notify, message: m }
`;

/** A store in memory: what was written, and the imports it knows. */
class MemoryStore implements RunImportStore {
  readonly saved: ImportedRunDraft[] = [];
  readonly known: { originRunId: string; runId: string; contentHash: string }[] = [];
  race: string | null = null;

  importsOf(_userId: string, originRunId: string) {
    return Promise.resolve(this.known.filter((known) => known.originRunId === originRunId));
  }

  save(draft: ImportedRunDraft): Promise<ImportSaved> {
    if (this.race !== null) {
      return Promise.resolve({ kind: 'already', runId: this.race });
    }
    this.saved.push(draft);
    this.known.push({
      originRunId: draft.record.id,
      runId: draft.id,
      contentHash: draft.contentHash,
    });
    return Promise.resolve({
      kind: 'created',
      run: { id: draft.id, origin: 'imported' } as unknown as StoredRunHead,
    });
  }
}

function importer(
  store = new MemoryStore(),
  facts: WorkflowTrailEntry[] = [],
  told: string[] = [],
) {
  const harness = triggerHarness();
  return new RunImport(
    new YauzlRunArchiveReader(),
    new AjvRunSchema(),
    harness.validator,
    store,
    { imported: (_userId, run) => told.push(run.id) },
    LIMITS,
    harness.ids,
    harness.clock,
    { record: (entry) => (facts.push(entry), Promise.resolve()) },
  );
}

const yamlOf = (value: unknown, header = '# exported\n') =>
  Buffer.from(`${header}${stringify(value)}`);
const pkg = (run: unknown, extra: { name: string; data: Buffer }[] = [], workflow = WORKFLOW) =>
  rawZip([
    { name: 'run.yaml', data: yamlOf(run) },
    { name: 'workflow.yaml', data: Buffer.from(workflow) },
    ...extra,
  ]);
const upload = (bytes: Buffer, fileName = 'run.zip') => ({ fileName, bytes });

/** The rules and fields a refusal says. */
async function rejection(promise: Promise<unknown>): Promise<string[]> {
  const error = await promise.then(
    () => null,
    (failure: unknown) => failure,
  );
  expect(error).toBeInstanceOf(WorkflowRunImportRejectedError);
  return (error as WorkflowRunImportRejectedError).details.map((d) => `${d.rule}@${d.field}`);
}

describe('validating what came — plan 33, B-13', () => {
  it('refuses a field it does not have, a wrong type and a text past its length, by path — S-71', async () => {
    const run = aRunRecord({ summary: 'x'.repeat(20_001) }) as unknown as Record<string, unknown>;
    run['extra'] = 1;
    run['depth'] = 'deep';

    expect(await rejection(importer().preview(upload(pkg(run)), WORKFLOW_OWNER))).toEqual(
      expect.arrayContaining(['schema@/extra', 'schema@/depth', 'schema@/summary']),
    );
  });

  it('refuses a future format, an unknown one and a workflow in place of a run — S-72, S-73', async () => {
    const formats = ['remote-claude/run@9', undefined, 'remote-claude/workflow@1'];
    for (const format of formats) {
      const error = await importer()
        .preview(upload(pkg({ ...aRunRecord(), format })), WORKFLOW_OWNER)
        .catch((failure: unknown) => failure);

      expect(error).toBeInstanceOf(WorkflowRunImportUnsupportedError);
      expect((error as WorkflowRunImportUnsupportedError).params).toEqual({
        format: format ?? null,
      });
    }
  });

  it('refuses YAML that does not parse, and an alias that expands without end — S-74', async () => {
    const bomb = `a: &a [x, x, x, x, x, x, x, x, x]\n${Array.from(
      { length: 12 },
      (_, i) =>
        `l${String(i + 1)}: &l${String(i + 1)} [${Array(9)
          .fill(i === 0 ? '*a' : `*l${String(i)}`)
          .join(', ')}]`,
    ).join('\n')}\n`;

    expect(
      await rejection(
        importer().preview(upload(Buffer.from('format: x\n\tbad: [')), WORKFLOW_OWNER),
      ),
    ).toEqual(['notYaml@run.yaml']);
    expect(await rejection(importer().preview(upload(Buffer.from(bomb)), WORKFLOW_OWNER))).toEqual([
      'notYaml@run.yaml',
    ]);
  });

  it('refuses what the database could not keep: a date, an amount, a repeated seq', () => {
    const record = aRunRecord({
      startedAt: 'yesterday',
      cost: { amount: 'lots', unit: 'usd', budget: null },
      steps: [aRecordStep(1), aRecordStep(1)],
    });

    expect(coherenceIssues(record)).toEqual(['/startedAt', '/cost/amount', '/steps/1/seq']);
  });

  it('ignores a header edited by hand: the same record, the same hash — S-75, S-91', () => {
    const record = aRunRecord();
    const reordered = Object.fromEntries(Object.entries(record).reverse());

    expect(recordHashOf(reordered)).toBe(recordHashOf(record));
    expect(recordHashOf({ ...record, summary: 'other' })).not.toBe(recordHashOf(record));
  });

  it('warns of a version that is invalid here, and of a step it does not have — S-76, S-77', async () => {
    const run = aRunRecord({ steps: [aRecordStep(1, { step: 'ghost' })] });
    const [preview] = await importer().preview(
      upload(pkg(run, [], 'format: remote-claude/workflow@1\nname: R\nsteps: {}\n')),
      WORKFLOW_OWNER,
    );

    expect(preview?.run?.warnings.map((warning) => warning.code)).toEqual(
      expect.arrayContaining(['workflowInvalid', 'stepUnknown']),
    );
  });

  it('says a log named but not sent, drops one sent but not named, and cuts one too big — S-78, S-79', async () => {
    const error = (log: string) => ({
      kind: 'timeout',
      messageKey: 'workflow.runError.timeout',
      params: {},
      details: null,
      log,
      diagnosis: null,
      remediations: ['stop'],
      open: false,
    });
    const run = aRunRecord({
      steps: [
        aRecordStep(1, { status: 'failed', error: error('check-1-1') }),
        aRecordStep(2, { status: 'failed', error: error('check-2-1') }),
      ],
    });
    const store = new MemoryStore();
    const zip = pkg(run, [
      { name: 'logs/check-1-1.log', data: Buffer.alloc(1_000, 65) },
      { name: 'logs/stray.log', data: Buffer.from('x') },
    ]);

    const [preview] = await importer(store).preview(upload(zip), WORKFLOW_OWNER);
    await importer(store).confirm(upload(zip), WORKFLOW_OWNER);

    expect(preview?.run?.warnings).toEqual(
      expect.arrayContaining([
        { code: 'logTruncated', params: { log: 'check-1-1', size: 1_000 } },
        { code: 'logUnreferenced', params: { log: 'stray' } },
        { code: 'logMissing', params: { log: 'check-2-1' } },
      ]),
    );
    const kept = store.saved[0]?.logs.get('check-1-1');
    expect(kept?.truncated).toBe(true);
    expect(kept?.bytes.byteLength).toBeLessThanOrEqual(200);
    expect(store.saved[0]?.logs.has('stray')).toBe(false);
  });

  it('takes a .run.yaml alone, warning that the version did not come', async () => {
    const [preview] = await importer().preview(
      upload(yamlOf(aRunRecord()), 'r.run.yaml'),
      WORKFLOW_OWNER,
    );

    expect(preview?.run?.warnings).toEqual([{ code: 'workflowMissing', params: {} }]);
    expect(preview?.run?.logs).toBe(0);
  });
});

describe('writing what came — plan 33, B-15', () => {
  it('writes once, tells the trail and the screens, and refuses the same package after — S-90, S-96', async () => {
    const store = new MemoryStore();
    const facts: WorkflowTrailEntry[] = [];
    const told: string[] = [];
    const zip = pkg(aRunRecord());

    const [result] = await importer(store, facts, told).confirm(upload(zip), WORKFLOW_OWNER);
    const again = importer(store).confirm(upload(zip), WORKFLOW_OWNER);

    expect(result?.created?.runId).toBe(store.saved[0]?.id);
    expect(store.saved[0]?.version.source).toBe(WORKFLOW);
    expect(facts[0]).toMatchObject({
      kind: 'workflow.run.imported',
      details: { originRunId: aRunRecord().id },
    });
    expect(JSON.stringify(facts)).not.toContain('All done');
    expect(told).toEqual([result?.created?.runId]);
    await expect(again).rejects.toBeInstanceOf(WorkflowRunAlreadyImportedError);
  });

  it('previews the same origin with other content as another run, never over it — S-82, S-83', async () => {
    const store = new MemoryStore();
    await importer(store).confirm(upload(pkg(aRunRecord())), WORKFLOW_OWNER);
    const first = store.saved[0]?.id;

    const [same] = await importer(store).preview(upload(pkg(aRunRecord())), WORKFLOW_OWNER);
    const [other] = await importer(store).preview(
      upload(pkg(aRunRecord({ summary: 'later' }))),
      WORKFLOW_OWNER,
    );

    expect(same?.run?.existing).toEqual({ relation: 'sameContent', runId: first });
    expect(other?.run?.existing).toEqual({ relation: 'sameOrigin', runId: first });
  });

  it('refuses a package that lost the race to the same one — S-93', async () => {
    const store = new MemoryStore();
    store.race = 'winner';

    await expect(
      importer(store).confirm(upload(pkg(aRunRecord())), WORKFLOW_OWNER),
    ).rejects.toMatchObject({
      params: { runId: 'winner' },
    });
  });

  it('writes the good packages of a zip of three, and says which was refused — S-84, S-95', async () => {
    const store = new MemoryStore();
    const many = rawZip([
      { name: 'a.zip', data: pkg(aRunRecord({ id: 'run-a' })), method: 0 },
      { name: 'b.zip', data: rawZip([{ name: '../x', data: Buffer.from('x') }]), method: 0 },
      { name: 'c.zip', data: pkg(aRunRecord({ id: 'run-c' })), method: 0 },
    ]);

    const preview = await importer(store).preview(upload(many), WORKFLOW_OWNER);
    const results = await importer(store).confirm(upload(many), WORKFLOW_OWNER);

    expect(preview.map((p) => (p.refused === null ? 'ok' : p.refused.code))).toEqual([
      'ok',
      'WORKFLOW_RUN_IMPORT_REJECTED',
      'ok',
    ]);
    expect(
      results.map((r) => (r.created === null ? r.refused?.details[0]?.rule : 'created')),
    ).toEqual(['created', 'parentPath', 'created']);
    expect(store.saved.map((draft) => draft.record.id)).toEqual(['run-a', 'run-c']);
  });

  it('keeps the refusals for the diagnostic: when, the code and the size — S-108', async () => {
    const runImport = importer();
    await runImport
      .preview(upload(rawZip([{ name: 'x.txt', data: Buffer.from('x') }])), WORKFLOW_OWNER)
      .catch(() => undefined);

    expect(runImport.recentRefusals()).toEqual([
      expect.objectContaining({
        userId: WORKFLOW_OWNER,
        code: 'WORKFLOW_RUN_IMPORT_REJECTED',
        bytes: expect.any(Number),
      }),
    ]);
  });
});
