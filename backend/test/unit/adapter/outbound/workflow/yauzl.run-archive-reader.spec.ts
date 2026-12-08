import { describe, expect, it } from 'vitest';

import { YauzlRunArchiveReader } from '@adapter/outbound/workflow/yauzl.run-archive-reader';
import type { RunImportLimits } from '@application/workflow';
import { WorkflowRunImportMediaTypeError, WorkflowRunImportRejectedError } from '@domain/workflow';
import { rawZip } from '../../../../support/workflow/raw-zip';

const LIMITS: RunImportLimits = {
  uploadBytes: 1_000_000,
  entryBytes: 100_000,
  unzippedBytes: 200_000,
  entries: 10,
  ratio: 100,
  logBytes: 1_000,
};

const reader = new YauzlRunArchiveReader();
const RUN = Buffer.from('format: remote-claude/run@1\n');
const a = (name: string, data: Buffer = RUN) => ({ name, data });

/** The rules [bytes] is refused with, as `rule@field`. */
async function refusal(bytes: Buffer, limits: RunImportLimits = LIMITS): Promise<string[]> {
  try {
    const archive = await reader.read('p.zip', bytes, limits);
    const refused = archive.kind === 'one' ? archive.package : archive.packages[0];
    if (refused !== undefined && 'refused' in refused) {
      return refused.refused.details.map((detail) => `${detail.rule}@${detail.field}`);
    }
    return [];
  } catch (error) {
    expect(error).toBeInstanceOf(WorkflowRunImportRejectedError);
    return (error as WorkflowRunImportRejectedError).details.map((d) => `${d.rule}@${d.field}`);
  }
}

describe('reading a package as hostile input — plan 33, B-12', () => {
  it('reads a package and a run alone by their content, whatever their name — S-56', async () => {
    const zip = rawZip([
      a('run.yaml'),
      a('workflow.yaml', Buffer.from('w')),
      a('logs/'),
      a('logs/check-1-1.log', Buffer.from('l')),
    ]);

    const archive = await reader.read('anything.txt', zip, LIMITS);
    const text = await reader.read('wrong.zip', RUN, LIMITS);

    expect(
      archive.kind === 'one' &&
        'files' in archive.package &&
        archive.package.files.logs.get('check-1-1'),
    ).toEqual(new Uint8Array(Buffer.from('l')));
    expect(
      text.kind === 'one' && 'files' in text.package && text.package.files.workflow,
    ).toBeNull();
  });

  it('refuses a binary that is neither — S-57', async () => {
    await expect(
      reader.read('x.png', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 1]), LIMITS),
    ).rejects.toBeInstanceOf(WorkflowRunImportMediaTypeError);
    await expect(
      reader.read('x.bin', Buffer.from([0xff, 0xfe, 0xfd]), LIMITS),
    ).rejects.toBeInstanceOf(WorkflowRunImportMediaTypeError);
  });

  it.each([
    ['../../etc/passwd', 'parentPath'],
    ['/etc/passwd', 'absolutePath'],
    ['C:/x.log', 'absolutePath'],
    ['logs\\a.log', 'backslash'],
  ])('refuses the entry %s — S-60, S-61', async (name, rule) => {
    expect(await refusal(rawZip([a('run.yaml'), a(name)]))).toEqual([`${rule}@${name}`]);
  });

  it('refuses a symbolic link — S-62', async () => {
    const zip = rawZip([
      a('run.yaml'),
      {
        name: 'workflow.yaml',
        data: Buffer.from('/etc/shadow'),
        externalAttributes: 0o120777 << 16,
      },
    ]);

    expect(await refusal(zip)).toEqual(['symlink@workflow.yaml']);
  });

  it('refuses entries outside the layout, all of them — S-63', async () => {
    expect(
      await refusal(rawZip([a('run.yaml'), a('notes.txt'), a('logs/sub/a.log'), a('logs/.x.log')])),
    ).toEqual([
      'outsideLayout@notes.txt',
      'outsideLayout@logs/sub/a.log',
      'outsideLayout@logs/.x.log',
    ]);
  });

  it('refuses two entries of one name, and a package with no run.yaml — S-64, S-65', async () => {
    expect(await refusal(rawZip([a('run.yaml'), a('run.yaml')]))).toEqual([
      'duplicateEntry@run.yaml',
    ]);
    expect(await refusal(rawZip([a('workflow.yaml')]))).toEqual(['missingRun@run.yaml']);
  });

  it('refuses one past the ratio, measured as it expands — S-66', async () => {
    const zeros = Buffer.alloc(50_000);

    expect(
      await refusal(rawZip([a('run.yaml'), a('logs/a.log', zeros)]), { ...LIMITS, ratio: 2 }),
    ).toEqual(['compressionRatio@logs/a.log']);
  });

  it('measures what an entry expands to, never what its header says — S-67', async () => {
    const zip = rawZip([
      a('run.yaml'),
      { name: 'logs/a.log', data: Buffer.alloc(150_000, 7), declaredSize: 1_000 },
    ]);

    expect(await refusal(zip, { ...LIMITS, ratio: 1_000_000 })).toEqual([
      'entryTooLarge@logs/a.log',
    ]);
    expect(
      await refusal(
        rawZip([
          a('run.yaml'),
          a('logs/a.log', Buffer.alloc(90_000, 1)),
          a('logs/b.log', Buffer.alloc(90_000, 2)),
          a('logs/c.log', Buffer.alloc(90_000, 3)),
        ]),
        {
          ...LIMITS,
          ratio: 1_000_000,
        },
      ),
    ).toEqual(['totalTooLarge@logs/c.log']);
  });

  it('takes the ceiling of entries, and refuses one above — S-68', async () => {
    const entries = [
      a('run.yaml'),
      ...Array.from({ length: 9 }, (_, index) => a(`logs/l${String(index)}.log`)),
    ];

    expect(await refusal(rawZip(entries))).toEqual([]);
    expect(await refusal(rawZip([...entries, a('logs/one-more.log')]))).toEqual([
      'tooManyEntries@logs/one-more.log',
    ]);
  });

  it('refuses a zip cut short, and an entry whose CRC is wrong — S-69', async () => {
    const whole = rawZip([a('run.yaml')]);

    expect(await refusal(whole.subarray(0, whole.length - 10))).toEqual(['corrupt@']);
    expect(await refusal(rawZip([{ name: 'run.yaml', data: RUN, crc: 1234 }]))).toEqual([
      'corrupt@run.yaml',
    ]);
  });

  it('says the rule and the entry, never a byte of it — S-70', async () => {
    const secret = Buffer.from('TOKEN=abc123');
    const details = await refusal(rawZip([a('run.yaml'), a('secrets.env', secret)]));

    expect(details).toEqual(['outsideLayout@secrets.env']);
    expect(JSON.stringify(details)).not.toContain('abc123');
  });

  it('reads a zip of packages one by one, one refused not refusing the others — D-15', async () => {
    const good = rawZip([a('run.yaml')]);
    const bad = rawZip([a('run.yaml'), a('../x')]);
    const many = rawZip([
      { name: 'one.zip', data: good, method: 0 },
      { name: 'two.zip', data: bad, method: 0 },
      { name: 'three.zip', data: Buffer.from('not a zip'), method: 0 },
    ]);

    const archive = await reader.read('runs.zip', many, LIMITS);

    expect(archive.kind).toBe('many');
    const packages = archive.kind === 'many' ? archive.packages : [];
    expect(packages.map((p) => ('files' in p ? 'ok' : p.refused.details[0]?.rule))).toEqual([
      'ok',
      'parentPath',
      'notZip',
    ]);
  });
});
