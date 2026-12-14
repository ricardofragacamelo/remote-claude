/**
 * The packages of runs the end-to-end suites of plan 33 import (B-28): written by hand — a zip of
 * our own, stored or deflated, every header ours — so the same run of the script gives the same
 * bytes, and each hostile package breaks exactly the rule it is named for (B-12). Pure: the script
 * writes and checks, this only makes.
 */

import { crc32, deflateRawSync } from 'node:zlib';

import { stringify } from 'yaml';

/** A version of a workflow "from another installation": one step that sends a notice. */
export const FIXTURE_WORKFLOW = [
  'format: remote-claude/workflow@1',
  'name: Revisao importada',
  'trigger: { on: manual }',
  'steps:',
  '  tell: { action: notify, message: done }',
  '',
].join('\n');

const AT = '2026-11-30T09:00:00.000Z';
const END = '2026-11-30T09:04:00.000Z';

/** What a run that ended says of its time, and what one still in course says. */
const ENDED = {
  position: null,
  finishedAt: END,
  durationMs: 240000,
  summary: 'Revisao feita em outra maquina.',
  stepStatus: 'succeeded',
  stepDurationMs: 240000,
};
const IN_COURSE = {
  position: { step: 'tell', seq: 1, item: null, attempt: 1, since: AT },
  finishedAt: null,
  durationMs: 60000,
  summary: null,
  stepStatus: 'running',
  stepDurationMs: null,
};

/** The decision a run exported in course left open at its origin. */
const OPEN_DECISION = {
  id: 'dec-elsewhere',
  seq: 1,
  step: 'tell',
  title: 'Seguir em frente?',
  status: 'open',
  answers: null,
  by: null,
  from: null,
  at: null,
};

/**
 * The record of a run of [FIXTURE_WORKFLOW] at another installation — ids that never exist here.
 *
 * @param {{ id: string, status?: string, decisionOpen?: boolean, format?: string }} options
 */
export function fixtureRecord({
  id,
  status = 'succeeded',
  decisionOpen = false,
  format = 'remote-claude/run@1',
}) {
  const time = status === 'succeeded' ? ENDED : IN_COURSE;
  const decisions = decisionOpen ? [OPEN_DECISION] : [];
  return {
    format,
    id,
    workflow: {
      id: 'wf-elsewhere',
      name: 'Revisao importada',
      version: 3,
      hash: 'sha256:elsewhere',
    },
    trigger: {
      on: 'manual',
      by: 'Alguem de outra maquina',
      from: 'web',
      at: AT,
      eventId: null,
      data: {},
    },
    inputs: {},
    status,
    position: time.position,
    startedAt: AT,
    finishedAt: time.finishedAt,
    durationMs: time.durationMs,
    cost: { amount: '1.25', unit: 'usd', budget: null },
    sessions: 1,
    depth: 0,
    parentRunId: null,
    limits: {
      maxDepth: 3,
      maxRunsPerHour: 10,
      timeoutMs: 3600000,
      maxCostUsd: null,
      maxSessions: 5,
      concurrency: 'skip',
      maxParallel: 1,
      maxVisits: 3,
    },
    summary: time.summary,
    counts: { steps: 1, decisions: decisions.length, remediations: 0, errors: 0 },
    steps: [
      {
        seq: 1,
        step: 'tell',
        action: 'notify',
        item: null,
        visit: 1,
        attempt: 1,
        status: time.stepStatus,
        startedAt: AT,
        finishedAt: time.finishedAt,
        durationMs: time.stepDurationMs,
        cost: '1.25',
        session: null,
        prompt: null,
        output: null,
        error: null,
        guidance: null,
        waitingFor: null,
      },
    ],
    decisions,
    remediations: [],
    origin: 'native',
  };
}

/** The text of a record, with the header an export writes. */
function runText(/** @type {unknown} */ record) {
  return `# Exported by remote-claude.\n${stringify(record, { lineWidth: 0 })}`;
}

/**
 * @typedef {object} Entry
 * @property {string} name
 * @property {Buffer} data
 * @property {0 | 8} [method] stored, or deflated (the default)
 * @property {number} [mode] the Unix mode, in the external attributes — a link is `0o120777`
 */

/**
 * A zip of [entries], every field fixed — the DOS date of 1980-01-01, the Unix mode of a file —, so
 * the same entries make the same bytes.
 *
 * @param {Entry[]} entries
 * @returns {Buffer}
 */
export function zipOf(entries) {
  const locals = [];
  const centrals = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, 'utf8');
    const method = entry.method ?? 8;
    const body = method === 8 ? deflateRawSync(entry.data, { level: 9 }) : entry.data;
    const crc = crc32(entry.data) >>> 0;
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0x0021, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    locals.push(local, name, body);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(0x031e, 4);
    central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(0x0021, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(body.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(((entry.mode ?? 0o100644) << 16) >>> 0, 38);
    central.writeUInt32LE(offset, 42);
    centrals.push(central, name);
    offset += local.length + name.length + body.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}

/** A package of [record]: `run.yaml`, the version that ran, and [extra] entries. */
function packageOf(/** @type {unknown} */ record, /** @type {Entry[]} */ extra = []) {
  return zipOf([
    { name: 'run.yaml', data: Buffer.from(runText(record)) },
    { name: 'workflow.yaml', data: Buffer.from(FIXTURE_WORKFLOW) },
    ...extra,
  ]);
}

/** The rule each hostile package breaks, by its file — what the suites expect it refused with. */
export const HOSTILE_RULES = {
  'hostile-parent.zip': 'parentPath',
  'hostile-absolute.zip': 'absolutePath',
  'hostile-symlink.zip': 'symlink',
  'hostile-outside.zip': 'outsideLayout',
  'hostile-ratio.zip': 'compressionRatio',
  'hostile-future.zip': 'futureFormat',
};

/**
 * Every fixture, by file name.
 *
 * @returns {Record<string, Buffer>}
 */
export function runFixtures() {
  const ended = fixtureRecord({ id: 'run-elsewhere-1' });
  const note = { name: 'workflow.yaml', data: Buffer.from(FIXTURE_WORKFLOW) };
  return {
    'imported-run.zip': packageOf(ended),
    'in-course-run.zip': packageOf(
      fixtureRecord({ id: 'run-elsewhere-2', status: 'running', decisionOpen: true }),
    ),
    'alone.run.yaml': Buffer.from(runText(fixtureRecord({ id: 'run-elsewhere-3' }))),
    'two-runs.zip': zipOf([
      { name: 'first.zip', data: packageOf(fixtureRecord({ id: 'run-elsewhere-4' })), method: 0 },
      { name: 'second.zip', data: packageOf(fixtureRecord({ id: 'run-elsewhere-5' })), method: 0 },
    ]),
    'hostile-parent.zip': packageOf(ended, [{ name: '../../escape.log', data: Buffer.from('x') }]),
    'hostile-absolute.zip': packageOf(ended, [{ name: '/etc/escape.log', data: Buffer.from('x') }]),
    'hostile-symlink.zip': zipOf([
      { name: 'run.yaml', data: Buffer.from(runText(ended)) },
      { ...note, data: Buffer.from('/etc/passwd'), mode: 0o120777 },
    ]),
    'hostile-outside.zip': packageOf(ended, [{ name: 'notes.txt', data: Buffer.from('notes') }]),
    'hostile-ratio.zip': packageOf(ended, [
      { name: 'logs/check-1-1.log', data: Buffer.alloc(4 * 1024 * 1024, 0x61) },
    ]),
    'hostile-future.zip': packageOf(
      fixtureRecord({ id: 'run-elsewhere-6', format: 'remote-claude/run@9' }),
    ),
    // The run plan 36 draws frozen (S-159) — its own package, so that importing it leaves the
    // first import of `imported-run.zip` to the suite of plan 33 (S-145, S-147).
    'flow-run.zip': packageOf(fixtureRecord({ id: 'run-elsewhere-7' })),
  };
}

/**
 * The fixtures whose versioned bytes differ from [fixtures] — absent, or not the same.
 *
 * @param {Record<string, Buffer>} fixtures
 * @param {(name: string) => Buffer | null} read
 * @returns {string[]}
 */
export function divergentRunFixtures(fixtures, read) {
  return Object.entries(fixtures)
    .filter(([name, bytes]) => {
      const versioned = read(name);
      return versioned === null || !versioned.equals(bytes);
    })
    .map(([name]) => name);
}
