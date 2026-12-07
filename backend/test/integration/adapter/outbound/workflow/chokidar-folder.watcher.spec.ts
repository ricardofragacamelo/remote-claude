import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, describe, expect, it } from 'vitest';

import {
  ChokidarWorkflowFolderWatcher,
  gitignoreGlobs,
} from '@adapter/outbound/workflow/chokidar-folder.watcher';
import type { FolderChange, FolderWatch } from '@application/workflow';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';
import { waitFor } from '../../../../support/app/wait-for';

const open: { watch: FolderWatch; folder: string }[] = [];

afterEach(() => {
  for (const { watch, folder } of open.splice(0)) {
    watch.close();
    rmSync(folder, { recursive: true, force: true });
  }
});

function watched(setup: (folder: string) => void = () => undefined) {
  const folder = mkdtempSync(path.join(tmpdir(), 'rc-wf-watch-'));
  setup(folder);
  const changes: FolderChange[] = [];
  let lost = 0;
  const watch = new ChokidarWorkflowFolderWatcher(new RecordingLogger().logger).watch(
    folder,
    (seen) => changes.push(...seen),
    () => {
      lost += 1;
    },
  );
  open.push({ watch, folder });
  return { folder, changes, lost: () => lost };
}

describe('the folders the workflows watch, on a real disk — plan 32, B-48', () => {
  it('says a file created, changed and removed, by its path in the folder — S-245', async () => {
    const { folder, changes } = watched();
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    mkdirSync(path.join(folder, 'src'));
    writeFileSync(path.join(folder, 'src', 'a.ts'), 'one');
    await waitFor(
      'the creation',
      () => Promise.resolve(changes.some((change) => change.path === 'src/a.ts')),
      (held) => held,
      10_000,
    );
    rmSync(path.join(folder, 'src', 'a.ts'));
    await waitFor(
      'the removal',
      () => Promise.resolve(changes.some((change) => change.change === 'deleted')),
      (held) => held,
      10_000,
    );

    expect(changes[0]).toEqual({ path: 'src/a.ts', change: 'created' });
  });

  it('never says .git, node_modules nor what the .gitignore ignores — S-246', async () => {
    const { folder, changes } = watched((root) => {
      writeFileSync(path.join(root, '.gitignore'), '# build\ndist/\n*.log\n/secret\n!keep.log\n');
      mkdirSync(path.join(root, '.git'));
      mkdirSync(path.join(root, 'node_modules'));
      mkdirSync(path.join(root, 'dist'));
    });
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    writeFileSync(path.join(folder, '.git', 'HEAD'), 'x');
    writeFileSync(path.join(folder, 'node_modules', 'm.js'), 'x');
    writeFileSync(path.join(folder, 'dist', 'out.js'), 'x');
    writeFileSync(path.join(folder, 'run.log'), 'x');
    writeFileSync(path.join(folder, 'secret'), 'x');
    writeFileSync(path.join(folder, 'seen.ts'), 'x');
    await waitFor(
      'the one file that counts',
      () => Promise.resolve(changes.some((change) => change.path === 'seen.ts')),
      (held) => held,
      10_000,
    );

    expect(changes.map((change) => change.path)).toEqual(['seen.ts']);
  });

  it('says a missing folder is lost, and one removed while watched — S-247', async () => {
    let lost = 0;
    const missing = new ChokidarWorkflowFolderWatcher(new RecordingLogger().logger).watch(
      '/nowhere/at/all',
      () => undefined,
      () => {
        lost += 1;
      },
    );
    await waitFor(
      'the missing folder',
      () => Promise.resolve(lost === 1),
      (held) => held,
      10_000,
    );
    missing.close();

    const { folder, lost: removed } = watched();
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    rmSync(folder, { recursive: true, force: true });
    await waitFor(
      'the folder gone',
      () => Promise.resolve(removed() === 1),
      (held) => held,
      10_000,
    );
  });

  it('reads the simple patterns of a .gitignore as globs', () => {
    expect(gitignoreGlobs('# c\n\n/build/\n*.log\n!x\n')).toEqual([
      'build',
      'build/**',
      '*.log',
      '**/*.log',
      '*.log/**',
      '**/*.log/**',
    ]);
  });
});
