import { describe, expect, it } from 'vitest';

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

import { parse } from 'yaml';

import {
  divergentRunFixtures,
  fixtureRecord,
  HOSTILE_RULES,
  runFixtures,
  zipOf,
} from '../../../scripts/lib/workflow-run-fixtures.mjs';

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');

/**
 * The names of the entries of a zip, from its central directory — found through the end record,
 * so a stored zip inside it is one entry, never its own entries.
 */
function names(/** @type {Buffer} */ zip) {
  const end = zip.length - 22;
  const count = zip.readUInt16LE(end + 10);
  const found = [];
  let at = zip.readUInt32LE(end + 16);
  for (let index = 0; index < count; index += 1) {
    const length = zip.readUInt16LE(at + 28);
    found.push(zip.subarray(at + 46, at + 46 + length).toString('utf8'));
    at += 46 + length + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  }
  return found;
}

describe('the packages of runs of plan 33 — S-142', () => {
  it('writes the same bytes on every run', () => {
    const first = runFixtures();
    const second = runFixtures();

    for (const [name, bytes] of Object.entries(first)) {
      expect(bytes.equals(second[name] ?? Buffer.alloc(0))).toBe(true);
    }
  });

  it('is what is versioned, in the one folder both suites read', () => {
    for (const folder of ['e2e/fixtures/workflow-runs']) {
      const read = (/** @type {string} */ name) => {
        const file = path.join(repoRoot, folder, name);
        return fs.existsSync(file) ? fs.readFileSync(file) : null;
      };
      expect(divergentRunFixtures(runFixtures(), read)).toEqual([]);
    }
    expect(divergentRunFixtures({ 'x.zip': Buffer.from('x') }, () => null)).toEqual(['x.zip']);
  });

  it('has one hostile package per rule, each breaking only it', () => {
    const fixtures = runFixtures();

    expect(Object.keys(HOSTILE_RULES).every((name) => name in fixtures)).toBe(true);
    expect(names(fixtures['hostile-parent.zip'] ?? Buffer.alloc(0))).toContain('../../escape.log');
    expect(names(fixtures['hostile-absolute.zip'] ?? Buffer.alloc(0))).toContain('/etc/escape.log');
    expect(names(fixtures['hostile-outside.zip'] ?? Buffer.alloc(0))).toContain('notes.txt');
    expect(names(fixtures['two-runs.zip'] ?? Buffer.alloc(0))).toEqual(['first.zip', 'second.zip']);
  });

  it('gives the run each suite imports a package of its own, never one another suite imports', () => {
    const fixtures = runFixtures();

    expect(names(fixtures['flow-run.zip'] ?? Buffer.alloc(0))).toEqual([
      'run.yaml',
      'workflow.yaml',
    ]);
    expect(fixtures['flow-run.zip']?.equals(fixtures['imported-run.zip'] ?? Buffer.alloc(0))).toBe(
      false,
    );
  });

  it('writes records of run@1 a valid package carries, the header in a comment', () => {
    const alone = (runFixtures()['alone.run.yaml'] ?? Buffer.alloc(0)).toString('utf8');

    expect(alone.startsWith('# ')).toBe(true);
    expect(parse(alone)).toEqual(fixtureRecord({ id: 'run-elsewhere-3' }));
    expect(
      fixtureRecord({ id: 'r', status: 'running', decisionOpen: true }).decisions,
    ).toHaveLength(1);
    expect(JSON.stringify(runFixtures())).not.toMatch(/eyJ|sk-|ghp_/);
  });

  it('stores or deflates an entry, as asked', () => {
    const data = Buffer.from('hello');
    const stored = zipOf([{ name: 'a', data, method: 0 }]);
    const deflated = zipOf([{ name: 'a', data }]);

    expect(stored.subarray(31, 36).equals(data)).toBe(true);
    expect(
      inflateRawSync(
        deflated.subarray(31, deflated.indexOf(Buffer.from([0x50, 0x4b, 0x01, 0x02]))),
      ).equals(data),
    ).toBe(true);
  });
});
