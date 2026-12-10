import { describe, expect, it } from 'vitest';
import { parse } from 'yaml';

import { YamlRunCodec } from '@adapter/outbound/workflow/yaml-run.codec';
import { YazlRunArchiveWriter } from '@adapter/outbound/workflow/yazl.run-archive-writer';
import { MarkdownRunReport, RunExport } from '@application/workflow';
import type { StoredRun, WorkflowTrailEntry } from '@application/workflow';
import {
  WorkflowRunExportTooLargeError,
  WorkflowRunExportUnrecordedError,
  WorkflowRunNotFoundError,
} from '@domain/workflow';
import { DocumentTranslator } from '@shared/i18n/document-translator';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import {
  aRun,
  aStep,
  WORKFLOW_NOW,
  WORKFLOW_OWNER,
  WORKFLOW_STRANGER,
} from '../../../support/builders/workflow.builder';
import {
  MemorySnapshots,
  MemoryTarget,
  memoryDesk,
  unzipped,
} from '../../../support/workflow/run-exchange.fakes';

/** A run that ended, with [overrides]. */
function storedRun(id: string, overrides: Partial<StoredRun> = {}): StoredRun {
  return {
    ...aRun('wf1', 'v1', { id, workflowName: 'Revisar' }),
    origin: 'native',
    status: 'succeeded',
    position: null,
    costAmount: '0.42',
    sessions: 1,
    summary: 'Feito',
    startedAt: WORKFLOW_NOW,
    finishedAt: WORKFLOW_NOW,
    rowVersion: 3,
    steps: [],
    items: [],
    remediations: [],
    decisions: [],
    wait: null,
    ...overrides,
  };
}

const SOURCE = '# the version that ran\nformat: remote-claude/workflow@1\nname: Revisar\n';

/** The export over [snapshots], recording into [facts] — or failing to, when [trailDown]. */
function exporter(
  snapshots: MemorySnapshots,
  facts: WorkflowTrailEntry[] = [],
  options: { trailDown?: boolean; runs?: number; bytes?: number } = {},
) {
  const text = new DocumentTranslator();
  return new RunExport(
    snapshots,
    memoryDesk(),
    new YamlRunCodec(),
    new MarkdownRunReport(text),
    new YazlRunArchiveWriter(),
    text,
    { runs: options.runs ?? 200, bytes: options.bytes ?? 1_000_000 },
    new FixedClock(new Date('2026-12-08T09:00:00.000Z')),
    {
      record: (entry) =>
        options.trailDown === true
          ? Promise.reject(new Error('db down'))
          : (facts.push(entry), Promise.resolve()),
    },
  );
}

describe('exporting one run — plan 33, B-05…B-09', () => {
  it('reads a run with no step yet, and writes its text with the header — S-08, S-11', async () => {
    const snapshots = new MemorySnapshots().add({
      run: storedRun('r1', { status: 'queued', startedAt: null, finishedAt: null, summary: null }),
      source: SOURCE,
      logs: {},
    });
    const target = new MemoryTarget();

    const done = await exporter(snapshots).one('r1', WORKFLOW_OWNER, 'yaml', 'pt-BR', target);

    expect(target.file?.contentType).toBe('text/yaml; charset=utf-8');
    expect(target.file?.fileName).toMatch(/^Revisar-\d{8}-\d{4}-.{2}\.run\.yaml$/);
    expect(target.text()).toContain('# Em andamento');
    const record = parse(target.text()) as { steps: unknown[]; status: string };
    expect(record.steps).toEqual([]);
    expect(record.status).toBe('queued');
    expect(done.runs).toBe(1);
    expect(snapshots.opened).toBe(0);
  });

  it('references the logs by name in the text, never their content — S-14', async () => {
    const snapshots = new MemorySnapshots().add({
      run: storedRun('r1', {
        steps: [
          aStep(1, {
            status: 'failed',
            error: {
              kind: 'timeout',
              messageKey: 'workflow.runError.timeout',
              params: {},
              details: null,
              log: 'check-3-1',
              diagnosis: null,
              remediations: ['stop'],
              open: false,
            },
          }),
        ],
      }),
      source: SOURCE,
      logs: { 'check-3-1': { text: 'SECRET LOG BODY' } },
    });
    const target = new MemoryTarget();

    await exporter(snapshots).one('r1', WORKFLOW_OWNER, 'yaml', null, target);

    expect(target.text()).toContain('log: check-3-1');
    expect(target.text()).not.toContain('SECRET LOG BODY');
  });

  it('answers somebody else’s run as one that does not exist, before any byte — S-07', async () => {
    const snapshots = new MemorySnapshots().add({ run: storedRun('r1'), source: SOURCE, logs: {} });
    const target = new MemoryTarget();
    const facts: WorkflowTrailEntry[] = [];

    await expect(
      exporter(snapshots, facts).one('r1', WORKFLOW_STRANGER, 'yaml', null, target),
    ).rejects.toBeInstanceOf(WorkflowRunNotFoundError);
    await expect(
      exporter(snapshots, facts).one('nope', WORKFLOW_OWNER, 'md', null, target),
    ).rejects.toBeInstanceOf(WorkflowRunNotFoundError);
    expect(target.file).toBeNull();
    expect(facts).toEqual([]);
  });

  it('records the fact with the format and the size, before the first byte, never the content — S-33', async () => {
    const snapshots = new MemorySnapshots().add({ run: storedRun('r1'), source: SOURCE, logs: {} });
    const facts: WorkflowTrailEntry[] = [];
    const target = new MemoryTarget();

    await exporter(snapshots, facts).one('r1', WORKFLOW_OWNER, 'md', 'en', target);

    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({
      kind: 'workflow.run.exported',
      subjectId: 'r1',
      details: { format: 'md', count: 1, ids: 'r1' },
    });
    expect(Number(facts[0]?.details['bytes'])).toBeGreaterThan(0);
    expect(JSON.stringify(facts[0])).not.toContain('Feito');
    expect(target.file?.contentType).toBe('text/markdown; charset=utf-8');
  });

  it('exports nothing when the trail does not record — S-34', async () => {
    const snapshots = new MemorySnapshots().add({ run: storedRun('r1'), source: SOURCE, logs: {} });
    const target = new MemoryTarget();

    await expect(
      exporter(snapshots, [], { trailDown: true }).one(
        'r1',
        WORKFLOW_OWNER,
        'bundle',
        null,
        target,
      ),
    ).rejects.toBeInstanceOf(WorkflowRunExportUnrecordedError);
    expect(target.file).toBeNull();
    expect(target.chunks).toEqual([]);
    expect(snapshots.opened).toBe(0);
  });

  it('stops reading when the client goes, the fact already kept — S-35', async () => {
    const snapshots = new MemorySnapshots().add({
      run: storedRun('r1'),
      source: SOURCE,
      logs: { big: { text: 'x'.repeat(100_000) } },
    });
    const facts: WorkflowTrailEntry[] = [];
    const target = new MemoryTarget(1);

    await exporter(snapshots, facts).one('r1', WORKFLOW_OWNER, 'bundle', null, target);

    expect(target.chunks).toHaveLength(1);
    expect(facts).toHaveLength(1);
    expect(snapshots.opened).toBe(0);
  });
});

describe('the package — plan 33, B-07', () => {
  it('has run.yaml, workflow.yaml byte for byte and the logs, stamped when the run was created', async () => {
    const snapshots = new MemorySnapshots().add({
      run: storedRun('r1'),
      source: SOURCE,
      logs: { 'check-2-1': { text: 'two' }, 'check-1-1': { text: 'one' } },
    });
    const target = new MemoryTarget();

    await exporter(snapshots).one('r1', WORKFLOW_OWNER, 'bundle', 'en', target);
    const entries = await unzipped(target.bytes());

    expect(entries.map((entry) => entry.name)).toEqual([
      'run.yaml',
      'workflow.yaml',
      'logs/check-1-1.log',
      'logs/check-2-1.log',
    ]);
    expect(entries[1]?.bytes.toString('utf8')).toBe(SOURCE);
    expect(entries[2]?.bytes.toString('utf8')).toBe('one');
    expect(entries[0]?.bytes.toString('utf8')).toContain('# Exported by remote-claude.');
    expect(target.file?.fileName).toMatch(/\.zip$/);
  });

  it('has no logs folder when the run has no log — S-19', async () => {
    const snapshots = new MemorySnapshots().add({ run: storedRun('r1'), source: SOURCE, logs: {} });
    const target = new MemoryTarget();

    await exporter(snapshots).one('r1', WORKFLOW_OWNER, 'bundle', null, target);

    expect((await unzipped(target.bytes())).map((entry) => entry.name)).toEqual([
      'run.yaml',
      'workflow.yaml',
    ]);
  });

  it('keeps a log that was cut as it was kept, with its mark — S-20', async () => {
    const cut = 'start\n[remote-claude: 10 bytes omitted]\nend';
    const snapshots = new MemorySnapshots().add({
      run: storedRun('r1'),
      source: SOURCE,
      logs: { 'check-1-1': { text: cut, truncated: true } },
    });
    const target = new MemoryTarget();

    await exporter(snapshots).one('r1', WORKFLOW_OWNER, 'bundle', null, target);

    expect((await unzipped(target.bytes()))[2]?.bytes.toString('utf8')).toBe(cut);
  });

  it('gives the same bytes twice for a run that ended — S-21', async () => {
    const snapshots = new MemorySnapshots().add({
      run: storedRun('r1'),
      source: SOURCE,
      logs: { 'check-1-1': { text: 'one' } },
    });
    const first = new MemoryTarget();
    const second = new MemoryTarget();

    await exporter(snapshots).one('r1', WORKFLOW_OWNER, 'bundle', 'en', first);
    await exporter(snapshots).one('r1', WORKFLOW_OWNER, 'bundle', 'en', second);

    expect(first.bytes().equals(second.bytes())).toBe(true);
  });
});

describe('the decisions of a run — B-05', () => {
  it('reads them from the box, as the record shows them', async () => {
    const snapshots = new MemorySnapshots().add({
      run: storedRun('r1', {
        decisions: [{ decisionId: 'd1', stepSeq: 1, step: 'ask', itemIndex: null }],
      }),
      source: SOURCE,
      logs: {},
    });
    const text = new DocumentTranslator();
    const runExport = new RunExport(
      snapshots,
      memoryDesk([
        {
          id: 'd1',
          title: 'Ship it?',
          status: 'answered',
          answers: [{ question: 0, chosen: ['yes'] }],
          by: 'user',
          from: 'web',
          at: WORKFLOW_NOW,
        },
      ]),
      new YamlRunCodec(),
      new MarkdownRunReport(text),
      new YazlRunArchiveWriter(),
      text,
      { runs: 10, bytes: 1_000_000 },
      new FixedClock(WORKFLOW_NOW),
      null,
    );
    const target = new MemoryTarget();

    await runExport.one('r1', WORKFLOW_OWNER, 'md', 'en', target);

    expect(target.text()).toContain('- Ship it? — answered: ');
    expect(target.text()).toContain('chosen');
  });
});

describe('exporting many — plan 33, B-10', () => {
  it('cuts the zip when a run counted is gone before its turn', async () => {
    const snapshots = new MemorySnapshots().add({ run: storedRun('r1'), source: SOURCE, logs: {} });
    const ghost = Object.create(snapshots) as MemorySnapshots;
    ghost.heads = (ids, userId) =>
      snapshots
        .heads(
          ids.filter((id) => id !== 'gone'),
          userId,
        )
        .then(
          (heads) =>
            new Map([...heads, ['gone', { workflowName: 'X', createdAt: WORKFLOW_NOW, size: 1 }]]),
        );

    await expect(
      exporter(ghost).many(['r1', 'gone'], WORKFLOW_OWNER, null, new MemoryTarget()),
    ).rejects.toBeInstanceOf(WorkflowRunNotFoundError);
  });

  const three = () =>
    new MemorySnapshots()
      .add({ run: storedRun('r1'), source: SOURCE, logs: {} })
      .add({ run: storedRun('r2'), source: SOURCE, logs: {} })
      .add({ run: storedRun('r3', { userId: WORKFLOW_STRANGER }), source: SOURCE, logs: {} });

  it('writes one package per run, named apart, and one fact with the ids and the count — S-38, S-44', async () => {
    const facts: WorkflowTrailEntry[] = [];
    const target = new MemoryTarget();
    const snapshots = three();

    await exporter(snapshots, facts).many(['r1', 'r2'], WORKFLOW_OWNER, 'en', target);
    const packages = await unzipped(target.bytes());

    expect(packages).toHaveLength(2);
    expect(new Set(packages.map((entry) => entry.name)).size).toBe(2);
    expect((await unzipped(packages[0]?.bytes ?? Buffer.alloc(0))).map((e) => e.name)).toEqual([
      'run.yaml',
      'workflow.yaml',
    ]);
    expect(facts).toHaveLength(1);
    expect(facts[0]?.details).toMatchObject({ format: 'zip', count: 2, ids: 'r1,r2' });
    expect(snapshots.opened).toBe(0);
  });

  it('counts the same id once — S-43', async () => {
    const facts: WorkflowTrailEntry[] = [];
    const target = new MemoryTarget();

    const done = await exporter(three(), facts).many(['r1', 'r1'], WORKFLOW_OWNER, null, target);

    expect(done.runs).toBe(1);
    expect(await unzipped(target.bytes())).toHaveLength(1);
  });

  it('refuses the whole request for one id of somebody else, before any byte — S-42', async () => {
    const target = new MemoryTarget();

    await expect(
      exporter(three()).many(['r1', 'r3', 'r2'], WORKFLOW_OWNER, null, target),
    ).rejects.toBeInstanceOf(WorkflowRunNotFoundError);
    expect(target.file).toBeNull();
  });

  it('exports exactly at the ceiling, and refuses one above with the count — S-39, S-40', async () => {
    await exporter(three(), [], { runs: 2 }).many(
      ['r1', 'r2'],
      WORKFLOW_OWNER,
      null,
      new MemoryTarget(),
    );

    const over = exporter(three(), [], { runs: 1 }).many(
      ['r1', 'r2'],
      WORKFLOW_OWNER,
      null,
      new MemoryTarget(),
    );
    await expect(over).rejects.toMatchObject({
      params: { limit: 1, count: 2, bytes: 200, maxBytes: 1_000_000 },
    });
    await expect(
      exporter(three(), [], { bytes: 199 }).many(
        ['r1', 'r2'],
        WORKFLOW_OWNER,
        null,
        new MemoryTarget(),
      ),
    ).rejects.toBeInstanceOf(WorkflowRunExportTooLargeError);
  });
});
