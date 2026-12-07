import { EventEmitter } from 'node:events';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { describe, expect, it } from 'vitest';
import type { ChokidarOptions, FSWatcher } from 'chokidar';

import { ChokidarWorkflowFolderWatcher } from '@adapter/outbound/workflow/chokidar-folder.watcher';
import type { FolderChange } from '@application/workflow';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

/** A stand-in for chokidar: the test says what it saw. */
class FakeWatcher extends EventEmitter {
  closed = 0;
  options: ChokidarOptions | null = null;

  close(): Promise<void> {
    this.closed += 1;
    return Promise.resolve();
  }
}

function watching() {
  const folder = mkdtempSync(path.join(tmpdir(), 'rc-wf-fake-'));
  const fake = new FakeWatcher();
  const changes: FolderChange[] = [];
  let lost = 0;
  const watch = new ChokidarWorkflowFolderWatcher(
    new RecordingLogger().logger,
    (_root, options) => {
      fake.options = options;
      return fake as unknown as FSWatcher;
    },
  ).watch(
    folder,
    (seen) => changes.push(...seen),
    () => {
      lost += 1;
    },
  );
  return { folder, fake, changes, watch, lost: () => lost };
}

describe('the watcher of a workflow’s folder, with chokidar stood in — plan 32, B-48', () => {
  it('says the changes of files, and nothing of folders', () => {
    const { folder, fake, changes, watch } = watching();
    fake.emit('all', 'add', path.join(folder, 'a.ts'));
    fake.emit('all', 'change', path.join(folder, 'a.ts'));
    fake.emit('all', 'unlink', path.join(folder, 'a.ts'));
    fake.emit('all', 'addDir', path.join(folder, 'src'));

    expect(changes).toEqual([
      { path: 'a.ts', change: 'created' },
      { path: 'a.ts', change: 'modified' },
      { path: 'a.ts', change: 'deleted' },
    ]);
    watch.close();
    expect(fake.closed).toBe(1);
    rmSync(folder, { recursive: true, force: true });
  });

  it('ignores the root never, and .git and node_modules always', () => {
    const { folder, fake, watch } = watching();
    const ignored = fake.options?.ignored as (path: string) => boolean;

    expect(ignored(folder)).toBe(false);
    expect(ignored(path.join(folder, '.git', 'HEAD'))).toBe(true);
    expect(ignored(path.join(folder, 'node_modules', 'x.js'))).toBe(true);
    expect(ignored(path.join(folder, 'src', 'a.ts'))).toBe(false);
    watch.close();
    rmSync(folder, { recursive: true, force: true });
  });

  it('is lost once on an error, on the root removed, or renamed away — S-247', () => {
    const error = watching();
    error.fake.emit('error', new Error('EMFILE'));
    error.fake.emit('error', new Error('again'));
    expect(error.lost()).toBe(1);
    rmSync(error.folder, { recursive: true, force: true });

    const removed = watching();
    removed.fake.emit('all', 'unlinkDir', removed.folder);
    expect(removed.lost()).toBe(1);
    rmSync(removed.folder, { recursive: true, force: true });

    const renamed = watching();
    renamed.fake.emit('raw', 'rename', path.basename(renamed.folder), {});
    expect(renamed.lost()).toBe(0);
    rmSync(renamed.folder, { recursive: true, force: true });
    renamed.fake.emit('raw', 'rename', path.basename(renamed.folder), {});
    renamed.fake.emit('raw', 'change', 'other', {});
    expect(renamed.lost()).toBe(1);
  });
});
