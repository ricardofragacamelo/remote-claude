import { describe, expect, it } from 'vitest';

import { ZipWorkflowArchives } from '@adapter/outbound/workflow/zip.workflow-archives';
import { fileNameOf, WorkflowExchange } from '@application/workflow';
import type { WorkflowFiles, WorkflowFileToWrite, WorkflowTrailEntry } from '@application/workflow';
import { FileExistsError } from '@domain/files';
import {
  DEFAULT_IMPORT_LIMITS,
  WorkflowImportMediaTypeError,
  WorkflowImportTooLargeError,
  WorkflowImportUnsupportedError,
  WorkflowNotFoundError,
} from '@domain/workflow';
import { WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { triggerHarness } from '../../../support/workflow/trigger-harness';

/** An allowed folder over memory: never over a file without its version. */
class FakeFiles implements WorkflowFiles {
  readonly files = new Map<string, { text: string; etag: string }>();
  private version = 0;

  write({ workspace, path, text, ifMatch }: WorkflowFileToWrite) {
    const key = `${workspace}/${path}`;
    const there = this.files.get(key);
    if (there !== undefined && ifMatch !== there.etag) {
      return Promise.reject(new FileExistsError(path, there.etag));
    }
    this.version += 1;
    const etag = `"v${String(this.version)}"`;
    this.files.set(key, { text, etag });
    return Promise.resolve({ path, etag });
  }

  read(_user: string, workspace: string, path: string): Promise<string> {
    return Promise.resolve(this.files.get(`${workspace}/${path}`)?.text ?? '');
  }
}

const text = (name: string, extra = '') =>
  `format: remote-claude/workflow@1\nname: ${name}\ntrigger: { on: manual }\nsteps:\n  tell: { action: notify, message: m${extra} }\n`;

function harness(limits = DEFAULT_IMPORT_LIMITS) {
  const base = triggerHarness();
  const files = new FakeFiles();
  const trail: WorkflowTrailEntry[] = [];
  const exchange = new WorkflowExchange(
    base.workflows,
    base.definitions,
    base.validator,
    files,
    new ZipWorkflowArchives(),
    limits,
    base.clock,
    { record: (entry) => Promise.resolve(void trail.push(entry)) },
  );
  return { ...base, files, trail, exchange };
}

describe('exporting workflows — plan 32, B-32', () => {
  it('gives the active version byte for byte, the latest without one, or the one asked — S-163, S-164', async () => {
    const h = harness();
    const id = await h.active(text('Revisar'));
    await h.definitions.save(id, WORKFLOW_OWNER, text('Revisar', '2'), 1);

    expect(await h.exchange.exportOne(id, WORKFLOW_OWNER, null)).toEqual({
      fileName: 'Revisar.yaml',
      text: text('Revisar'),
    });
    expect((await h.exchange.exportOne(id, WORKFLOW_OWNER, 2)).text).toBe(text('Revisar', '2'));
    await h.definitions.deactivate(id, WORKFLOW_OWNER);
    expect((await h.exchange.exportOne(id, WORKFLOW_OWNER, null)).text).toBe(text('Revisar', '2'));
    expect(h.trail.at(-1)).toMatchObject({
      kind: 'workflow.exported',
      details: { format: 'yaml' },
    });
    await expect(h.exchange.exportOne('nope', WORKFLOW_OWNER, null)).rejects.toBeInstanceOf(
      WorkflowNotFoundError,
    );
  });

  it('zips many, names made unique — S-165', async () => {
    const h = harness();
    const a = (await h.definitions.create(WORKFLOW_OWNER, text('Igual'))).id;
    const b = (await h.definitions.create(WORKFLOW_OWNER, text('Igual', 'b'))).id;
    const zip = await h.exchange.exportMany([a, b], WORKFLOW_OWNER);
    const entries = await new ZipWorkflowArchives().unzip(zip, {
      entries: 10,
      unzippedBytes: 100_000,
    });

    expect(entries.map((entry) => entry.name)).toEqual(['Igual.yaml', 'Igual (2).yaml']);
    expect(h.trail.at(-1)).toMatchObject({ details: { format: 'zip', count: 2 } });
  });

  it('writes into a folder, and never over a file without its version — S-166, S-167', async () => {
    const h = harness();
    const id = (await h.definitions.create(WORKFLOW_OWNER, text('Pasta'))).id;
    const target = { workspace: '/w', path: 'wf/pasta.yaml', ifMatch: null, version: null };
    const first = await h.exchange.exportTo(id, WORKFLOW_OWNER, target);

    await expect(h.exchange.exportTo(id, WORKFLOW_OWNER, target)).rejects.toBeInstanceOf(
      FileExistsError,
    );
    await h.exchange.exportTo(id, WORKFLOW_OWNER, { ...target, ifMatch: first.etag });
    expect(h.trail.at(-1)).toMatchObject({ details: { format: 'folder', replaced: true } });
  });

  it('names a file after its workflow, with nothing a disk trips on', () => {
    expect(fileNameOf('Revisar PR: rápido/lento?')).toBe('Revisar PR- rápido-lento-.yaml');
    expect(fileNameOf('...')).toBe('workflow.yaml');
    expect(fileNameOf('a\u0001b')).toBe('a-b.yaml');
  });
});

describe('importing workflows — plan 32, B-33', () => {
  it('previews without saving: the check, and the workflow of the same name — S-169, S-172', async () => {
    const h = harness();
    const id = (await h.definitions.create(WORKFLOW_OWNER, text('Existe'))).id;
    const [same] = await h.exchange.preview(
      { kind: 'text', yaml: text('Existe'), fileName: null },
      WORKFLOW_OWNER,
    );
    const [fresh] = await h.exchange.preview(
      { kind: 'text', yaml: text('Novo'), fileName: 'novo.yaml' },
      WORKFLOW_OWNER,
    );

    expect(same).toMatchObject({
      fileName: 'workflow.yaml',
      name: 'Existe',
      suggested: { workflowId: id },
      sameAsLatest: true,
    });
    expect(fresh).toMatchObject({ fileName: 'novo.yaml', suggested: null, sameAsLatest: false });
    expect(fresh?.check.valid).toBe(true);
    expect((await h.workflows.list(WORKFLOW_OWNER)).map((w) => w.name)).toEqual(['Existe']);
  });

  it('saves a new workflow inactive, or a new version of an active one, and nothing twice — S-170, S-171, S-182', async () => {
    const h = harness();
    const active = await h.active(text('Ativo'));
    const [created] = await h.exchange.importFiles(
      { kind: 'text', yaml: text('Novo'), fileName: 'novo.yaml' },
      WORKFLOW_OWNER,
      {},
    );
    const [over] = await h.exchange.importFiles(
      { kind: 'text', yaml: text('Ativo', 'x'), fileName: 'ativo.yaml' },
      WORKFLOW_OWNER,
      {},
    );
    const [again] = await h.exchange.importFiles(
      { kind: 'text', yaml: text('Ativo', 'x'), fileName: 'ativo.yaml' },
      WORKFLOW_OWNER,
      { 'ativo.yaml': active },
    );

    expect(created).toMatchObject({ created: true, unchanged: false, version: 1, valid: true });
    expect((await h.definitions.read(created?.workflowId ?? '', WORKFLOW_OWNER)).active).toBeNull();
    expect(over).toMatchObject({
      workflowId: active,
      created: false,
      unchanged: false,
      version: 2,
    });
    expect((await h.definitions.read(active, WORKFLOW_OWNER)).active?.version).toBe(1);
    expect(again).toMatchObject({ unchanged: true, version: 2 });
    const latest = (await h.definitions.read(active, WORKFLOW_OWNER)).latest;
    expect(latest).toMatchObject({ origin: 'import', importedFileName: 'ativo.yaml' });
    expect(h.trail.at(-1)).toMatchObject({
      kind: 'workflow.imported',
      details: { files: 1, unchanged: 1 },
    });
  });

  it('imports every workflow of a zip, the invalid one marked — S-174', async () => {
    const h = harness();
    const zip = await new ZipWorkflowArchives().zip([
      { name: 'a.yaml', text: text('A') },
      { name: 'b.yaml', text: text('B') },
      { name: 'leia.txt', text: 'not a workflow' },
      { name: 'c.yaml', text: text('C').replace('action: notify', 'action: nada') },
    ]);
    const imported = await h.exchange.importFiles(
      { kind: 'upload', fileName: 'pack.zip', bytes: zip },
      WORKFLOW_OWNER,
      {},
    );

    expect(imported.map((one) => [one.fileName, one.valid])).toEqual([
      ['a.yaml', true],
      ['b.yaml', true],
      ['c.yaml', false],
    ]);
  });

  it('reads a pasted text, an upload and a file of a folder the same way — S-173', async () => {
    const h = harness();
    h.files.files.set('/w/f.yaml', { text: text('Mesmo'), etag: '"1"' });
    const pasted = await h.exchange.preview(
      { kind: 'text', yaml: text('Mesmo'), fileName: 'f.yaml' },
      WORKFLOW_OWNER,
    );
    const uploaded = await h.exchange.preview(
      { kind: 'upload', fileName: 'f.yaml', bytes: new TextEncoder().encode(text('Mesmo')) },
      WORKFLOW_OWNER,
    );
    const folder = await h.exchange.preview(
      { kind: 'folder', workspace: '/w', path: 'f.yaml' },
      WORKFLOW_OWNER,
    );

    // The lines of each step are read from each text by a function of its own (plan 36, B-05):
    // the same text is the same answer everywhere else.
    const read = (preview: typeof pasted) => JSON.parse(JSON.stringify(preview)) as unknown;
    expect(read(uploaded)).toEqual(read(pasted));
    expect(read(folder)).toEqual(read(pasted));
  });

  it('refuses past the ceilings, a file that is not a workflow, and another type — each in the trail — S-175, S-179, S-180', async () => {
    const h = harness({ ...DEFAULT_IMPORT_LIMITS, fileBytes: 2_048, zipBytes: 64 });
    const at = (yaml: string) =>
      h.exchange.preview({ kind: 'text', yaml, fileName: 'x.yaml' }, WORKFLOW_OWNER);
    const exact = `${text('Limite')}#${'x'.repeat(2_048 - text('Limite').length - 2)}\n`;

    expect(new TextEncoder().encode(exact).byteLength).toBe(2_048);
    await expect(at(exact)).resolves.toHaveLength(1);
    await expect(at(`${exact}x`)).rejects.toBeInstanceOf(WorkflowImportTooLargeError);
    await expect(at('a: [')).rejects.toMatchObject({ reason: 'notYaml' });
    await expect(at('format: remote-claude/workflow@9\nname: x\n')).rejects.toMatchObject({
      reason: 'futureFormat',
    });
    await expect(at('format: outra-coisa\nname: x\n')).rejects.toMatchObject({
      reason: 'unknownFormat',
    });
    await expect(
      h.exchange.preview(
        { kind: 'upload', fileName: 'a.pdf', bytes: new Uint8Array(3) },
        WORKFLOW_OWNER,
      ),
    ).rejects.toBeInstanceOf(WorkflowImportMediaTypeError);
    await expect(
      h.exchange.preview({ kind: 'folder', workspace: '/w', path: 'a.zip' }, WORKFLOW_OWNER),
    ).rejects.toBeInstanceOf(WorkflowImportMediaTypeError);
    await expect(
      h.exchange.preview(
        { kind: 'upload', fileName: 'p.zip', bytes: new Uint8Array(65) },
        WORKFLOW_OWNER,
      ),
    ).rejects.toMatchObject({ ceiling: 'zip' });
    await expect(
      h.exchange.preview(
        { kind: 'upload', fileName: 'a.yaml', bytes: new Uint8Array([0xff, 0xfe, 0xfd]) },
        WORKFLOW_OWNER,
      ),
    ).rejects.toBeInstanceOf(WorkflowImportUnsupportedError);

    expect(
      h.trail
        .filter((entry) => entry.kind === 'workflow.importRefused')
        .map((entry) => entry.details['reason']),
    ).toEqual([
      'tooLarge:file',
      'notYaml',
      'futureFormat',
      'unknownFormat',
      'mediaType',
      'mediaType',
      'tooLarge:zip',
      'notYaml',
    ]);
    expect(h.exchange.recentRefusals()[0]).toMatchObject({ from: 'upload', reason: 'notYaml' });
  });

  it('refuses an alias bomb before expanding it — S-178', async () => {
    const h = harness();
    const bomb = `a: &a [x]\n${Array.from({ length: 1_001 }, (_, index) => `k${String(index)}: *a`).join('\n')}\n`;

    await expect(
      h.exchange.preview({ kind: 'text', yaml: bomb, fileName: 'bomba.yaml' }, WORKFLOW_OWNER),
    ).rejects.toMatchObject({ code: 'WORKFLOW_IMPORT_UNSUPPORTED', reason: 'notYaml' });
  });

  it('keeps only the newest refusals', async () => {
    const h = harness();
    for (let index = 0; index < 25; index += 1) {
      await h.exchange
        .preview({ kind: 'text', yaml: 'a: [', fileName: null }, WORKFLOW_OWNER)
        .catch(() => undefined);
    }
    expect(h.exchange.recentRefusals()).toHaveLength(20);
  });
});
