import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';

import { afterAll, beforeAll, describe, expect, it } from 'vitest';

/**
 * The worker of `monaco-yaml` on the dev server (plan 36, D-51).
 *
 * The end-to-end suite runs against the build, where the bundler reaches everything a worker
 * imports. The dev server does not, so what it has to be told is only wrong there — and only with a
 * cold cache, as after an install.
 */

const PROBE = path.join(import.meta.dirname, '..', '..', 'support', 'yaml-worker-probe.mjs');

interface Walk {
  readonly late: readonly string[];
  readonly commonJs: readonly string[];
  readonly served: number;
}

let cacheDir: string;
let walk: Walk;

beforeAll(async () => {
  cacheDir = fs.mkdtempSync(path.join(os.tmpdir(), 'rc-yaml-worker-'));
  const { stdout } = await promisify(execFile)(process.execPath, [PROBE, cacheDir]);
  walk = JSON.parse(stdout) as Walk;
}, 120_000);

afterAll(() => {
  fs.rmSync(cacheDir, { recursive: true, force: true });
});

describe('the worker of the YAML editor on the dev server', () => {
  it('finds no dependency late, which would re-bundle React under the open page (S-162)', () => {
    expect(walk.served).toBeGreaterThan(1);
    expect(walk.late).toEqual([]);
  });

  it('is never served a CommonJS file, which would kill it (S-162)', () => {
    expect(walk.commonJs).toEqual([]);
  });
});
