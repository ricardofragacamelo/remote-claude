import type { Stats } from 'node:fs';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { NodeUndoDisk } from '@adapter/outbound/checkpoint/node-undo.disk';
import { RecordingLogger } from '../../../../support/fakes/recording-logger';

// `vi.hoisted` so this exists by the time `vi.mock` below — itself hoisted above every import of
// this file — runs.
const looked = vi.hoisted(() => ({ unnamed: 0, calls: 0 }));

// Only `lstat` changes: the first [looked.unnamed] looks see the file with no name, as a look that
// lands between the two names of a rename does. Everything else is the real filesystem.
vi.mock('node:fs/promises', async (importOriginal) => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return {
    ...actual,
    lstat: async (target: string): Promise<Stats> => {
      const stats = await actual.lstat(target);
      looked.calls += 1;
      if (looked.calls <= looked.unnamed) {
        Object.defineProperty(stats, 'nlink', { value: 0 });
      }
      return stats;
    },
  };
});

/**
 * A file renamed over while the undo disk looks at it (plan 08, S-118): seen with no name at all, it is
 * read — never refused as a link would be —, however long the rename holds it there. Writing over it
 * still asks for a plain file. The race itself, real, is in the integration spec of the adapter.
 */
describe('NodeUndoDisk — a file replaced while it is read', () => {
  let root: string;
  let disk: NodeUndoDisk;

  beforeEach(async () => {
    root = await realpath(await mkdtemp(path.join(tmpdir(), 'rc-undo-replaced-')));
    await writeFile(path.join(root, 'config.json'), 'whole\n', 'utf8');
    disk = new NodeUndoDisk(new RecordingLogger().logger);
    looked.calls = 0;
  });

  afterEach(async () => {
    await rm(root, { recursive: true, force: true });
  });

  it('reads it at the first look, even when it never has a name', async () => {
    looked.unnamed = Number.MAX_SAFE_INTEGER;

    const read = await disk.read(path.join(root, 'config.json'), 100);

    expect(read.kind === 'file' ? Buffer.from(read.bytes).toString('utf8') : read.kind).toBe(
      'whole\n',
    );
    expect(looked.calls).toBe(1);
    expect((await disk.observe(path.join(root, 'config.json'))).kind).toBe('file');
  });

  it('still refuses to write over it or to remove it', async () => {
    looked.unnamed = Number.MAX_SAFE_INTEGER;
    const target = path.join(root, 'config.json');

    await expect(disk.write(target, Buffer.from('new\n'))).rejects.toThrow('plain file');
    await expect(disk.remove(target)).rejects.toThrow('plain file');
    expect((await disk.read(target, 100)).kind).toBe('file');
  });
});
