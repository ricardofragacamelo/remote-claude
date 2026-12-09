#!/usr/bin/env node
/**
 * Writes the packages of runs the end-to-end suites of plan 33 import (B-28) into
 * `e2e/fixtures/workflow-runs/`, or checks that the versioned ones are still what this script writes
 * (S-142). The app reads the one it imports from there too, compiled in by `scripts/mobile.mjs`: a
 * device has no repository (D-43).
 *
 * Usage:
 *   node scripts/workflow-run-fixtures.mjs           # (re)writes them
 *   node scripts/workflow-run-fixtures.mjs --check   # exit 1 when a versioned one differs
 */

import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

import { divergentRunFixtures, runFixtures } from './lib/workflow-run-fixtures.mjs';
import { repoRoot } from './lib/paths.mjs';
import { fail, hint, ok, title } from './lib/ui.mjs';

/** Where the suites read them — one folder, for the web and for the app (D-43). */
export const FIXTURE_FOLDERS = [path.join(repoRoot, 'e2e', 'fixtures', 'workflow-runs')];

const fixtures = runFixtures();

if (process.argv.includes('--check')) {
  title('workflow run fixtures — check');
  let divergent = 0;
  for (const folder of FIXTURE_FOLDERS) {
    const read = (/** @type {string} */ name) => {
      const file = path.join(folder, name);
      return fs.existsSync(file) ? fs.readFileSync(file) : null;
    };
    const differ = divergentRunFixtures(fixtures, read);
    divergent += differ.length;
    for (const name of Object.keys(fixtures)) {
      const where = path.relative(repoRoot, path.join(folder, name));
      if (differ.includes(name)) {
        fail(where, 'is not what the script writes');
      } else {
        ok(where);
      }
    }
  }
  if (divergent > 0) {
    hint('run `node scripts/workflow-run-fixtures.mjs` and commit the files it writes');
    process.exit(1);
  }
} else {
  title('workflow run fixtures');
  for (const folder of FIXTURE_FOLDERS) {
    fs.mkdirSync(folder, { recursive: true });
    for (const [name, bytes] of Object.entries(fixtures)) {
      fs.writeFileSync(path.join(folder, name), bytes);
      ok(path.relative(repoRoot, path.join(folder, name)), `${String(bytes.length)} bytes`);
    }
  }
}
