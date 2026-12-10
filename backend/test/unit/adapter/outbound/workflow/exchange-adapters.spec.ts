import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';
import { ZipFile } from 'yazl';

import { whenRan, YamlRunCodec } from '@adapter/outbound/workflow/yaml-run.codec';
import { refusalOf, ZipWorkflowArchives } from '@adapter/outbound/workflow/zip.workflow-archives';
import { toRunRecord } from '@application/workflow';
import type { StoredRun } from '@application/workflow';
import { WorkflowImportTooLargeError, WorkflowImportUnsupportedError } from '@domain/workflow';
import { contractValidator, validatorOf } from '../../../../support/contracts/json-schemas';
import {
  WORKFLOW_NOW,
  WORKFLOW_OWNER,
  aRun,
  aStep,
} from '../../../../support/builders/workflow.builder';

const at = (ms: number) => new Date(WORKFLOW_NOW.getTime() + ms);

function ended(steps: StoredRun['steps']): StoredRun {
  return {
    ...aRun('wf-1', 'v-1', {
      id: 'run-1',
      trigger: {
        on: 'manual',
        by: WORKFLOW_OWNER,
        from: 'mobile',
        at: WORKFLOW_NOW.toISOString(),
        eventId: 'e',
        data: {},
      },
      limits: {
        maxDepth: 3,
        maxRunsPerHour: 60,
        timeoutMs: 3_600_000,
        maxCostUsd: '5.00',
        maxSessions: 10,
        concurrency: 'skip',
        maxParallel: 1,
        maxVisits: 10,
      },
      locale: 'pt-BR',
    }),
    origin: 'native',
    status: 'succeeded',
    position: null,
    costAmount: '1.250000000',
    sessions: 1,
    summary: 'feito',
    startedAt: WORKFLOW_NOW,
    finishedAt: at(3_725_000),
    rowVersion: 7,
    steps,
    items: [],
    remediations: [],
    decisions: [],
    wait: { kind: 'turn', reference: 'secret-wait', until: null },
  };
}

const STEPS = [
  aStep(2, {
    step: 'check',
    status: 'succeeded',
    startedAt: at(90_000),
    finishedAt: at(3_725_000),
    output: { passed: true },
  }),
  aStep(1, {
    step: 'preflight',
    status: 'succeeded',
    startedAt: WORKFLOW_NOW,
    finishedAt: at(88_000),
    session: { id: 'S1', conversation: { engine: 'claude', id: 'c-1' }, title: null },
    prompt: 'faça',
  }),
  aStep(3, { step: 'late', status: 'running', startedAt: at(5_000), finishedAt: null }),
  aStep(4, { step: 'never', status: 'pending', startedAt: null }),
];

describe('the run@1 text — plan 32, B-31', () => {
  it('writes a run that ended as run@1, valid in its schema, the steps in the order of seq — S-159', () => {
    const text = new YamlRunCodec().runText(
      toRunRecord({ run: ended(STEPS), hash: 'sha256:abc', decisions: [] }, WORKFLOW_NOW),
    );
    const parsed = parse(text) as Record<string, unknown>;
    const validate = validatorOf(contractValidator(), 'formats/run.schema.json');

    expect(validate(parsed), JSON.stringify(validate.errors)).toBe(true);
    expect(text.startsWith('format: remote-claude/run@1\n')).toBe(true);
    expect((parsed['steps'] as { seq: number }[]).map((step) => step.seq)).toEqual([1, 2, 3, 4]);
    expect(text).toContain('# 10:00:00 → 10:01:28 (1m28s)');
    expect(text).toContain('# 10:01:30 → 11:02:05 (1h00m35s)');
    expect(text).toContain('# 10:00:05 →');
    expect(text).not.toMatch(/^#.*Execução/m);
  });

  it('writes only what the record keeps — never the wait, the row version, the owner or the locale — S-162', () => {
    const text = new YamlRunCodec().runText(
      toRunRecord({ run: ended(STEPS), hash: '', decisions: [] }, WORKFLOW_NOW),
    );

    for (const kept of ['secret-wait', 'rowVersion', 'pt-BR', 'locale', 'userId']) {
      expect(text).not.toContain(kept);
    }
  });

  it('says how long a step took, to the second', () => {
    const step = (durationMs: number | null) =>
      ({
        startedAt: WORKFLOW_NOW.toISOString(),
        finishedAt: at(1_000).toISOString(),
        durationMs,
      }) as never;
    expect(whenRan(step(12_000))).toBe('10:00:00 → 10:00:01 (12s)');
    expect(whenRan(step(null))).toBe('10:00:00 → 10:00:01');
    expect(whenRan({ startedAt: null } as never)).toBeNull();
  });
});

/** A zip of [files], as a test writes it. */
function zipOf(files: Record<string, string | Buffer>, compress = true): Promise<Uint8Array> {
  const zip = new ZipFile();
  for (const [name, content] of Object.entries(files)) {
    if (name.endsWith('/')) {
      zip.addEmptyDirectory(name);
    } else {
      zip.addBuffer(Buffer.isBuffer(content) ? content : Buffer.from(content), name, { compress });
    }
  }
  zip.end();
  return new Promise((resolve) => {
    const chunks: Buffer[] = [];
    zip.outputStream.on('data', (chunk: Buffer) => chunks.push(chunk));
    zip.outputStream.on('end', () => resolve(new Uint8Array(Buffer.concat(chunks))));
  });
}

const LIMITS = { entries: 3, unzippedBytes: 1_024 };

describe('the zip of an exchange — plan 32, B-32, B-33', () => {
  const archives = new ZipWorkflowArchives();

  it('writes one entry per file and reads them back, folders skipped', async () => {
    const written = await archives.zip([
      { name: 'a.yaml', text: 'name: a' },
      { name: 'b.yaml', text: 'name: b' },
    ]);
    const read = await archives.unzip(written, LIMITS);
    expect(read.map((entry) => [entry.name, Buffer.from(entry.bytes).toString()])).toEqual([
      ['a.yaml', 'name: a'],
      ['b.yaml', 'name: b'],
    ]);
    const withFolder = await archives.unzip(await zipOf({ 'dir/': '', 'dir/c.yaml': 'c' }), LIMITS);
    expect(withFolder.map((entry) => entry.name)).toEqual(['dir/c.yaml']);
  });

  it('stops an archive that expands past its ceiling, whatever its size compressed — S-176', async () => {
    const bomb = await zipOf({ 'big.yaml': Buffer.alloc(64 * 1_024, 32) });
    expect(bomb.byteLength).toBeLessThan(1_024);
    await expect(archives.unzip(bomb, LIMITS)).rejects.toMatchObject({ ceiling: 'unzipped' });
    await expect(archives.unzip(bomb, LIMITS)).rejects.toBeInstanceOf(WorkflowImportTooLargeError);
  });

  it('refuses more entries than allowed', async () => {
    const many = await zipOf({ 'a.yaml': 'a', 'b.yaml': 'b', 'c.yaml': 'c', 'd.yaml': 'd' });
    await expect(archives.unzip(many, LIMITS)).rejects.toMatchObject({ ceiling: 'entries' });
  });

  it('refuses the whole file for an entry that would leave it — S-177', async () => {
    expect(refusalOf(new Error('absolute path: /etc/a.yaml')).reason).toBe('unsafeEntry');
    expect(refusalOf(new Error('invalid characters in fileName: a\\b')).reason).toBe('unsafeEntry');
    expect(refusalOf(new Error('end of central directory record signature not found')).reason).toBe(
      'notYaml',
    );
    const crafted = Buffer.from(await zipOf({ 'aa/x.yaml': 'x' }, false))
      .toString('latin1')
      .replaceAll('aa/x.yaml', '../x.yaml');
    await expect(
      archives.unzip(new Uint8Array(Buffer.from(crafted, 'latin1')), LIMITS),
    ).rejects.toMatchObject({
      reason: 'unsafeEntry',
    });
  });

  it('reads an entry it cannot open, or whose data is broken, as no workflow', async () => {
    const stored = Buffer.from(await zipOf({ 'a.yaml': 'name: a' }, false));
    const unknownMethod = Buffer.from(stored);
    for (let at = 0; at < unknownMethod.length - 4; at += 1) {
      const signature = unknownMethod.readUInt32LE(at);
      if (signature === 0x04034b50) {
        unknownMethod.writeUInt16LE(99, at + 8);
      }
      if (signature === 0x02014b50) {
        unknownMethod.writeUInt16LE(99, at + 10);
      }
    }
    await expect(archives.unzip(new Uint8Array(unknownMethod), LIMITS)).rejects.toMatchObject({
      reason: 'notYaml',
    });

    const deflated = Buffer.from(await zipOf({ 'b.yaml': 'name: b '.repeat(40) }));
    const broken = Buffer.from(deflated);
    // Inside the compressed data, past the local header of `b.yaml` (30 bytes and its name).
    broken.fill(0xff, 36, 44);
    await expect(archives.unzip(new Uint8Array(broken), LIMITS)).rejects.toMatchObject({
      reason: 'notYaml',
    });
  });

  it('reads what is not a zip as no workflow at all', async () => {
    await expect(
      archives.unzip(new Uint8Array(Buffer.from('not a zip')), LIMITS),
    ).rejects.toBeInstanceOf(WorkflowImportUnsupportedError);
  });
});
