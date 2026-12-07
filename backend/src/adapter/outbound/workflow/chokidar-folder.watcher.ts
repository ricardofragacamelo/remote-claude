import { existsSync, readFileSync } from 'node:fs';
import { basename, join, posix, relative, sep } from 'node:path';

import { watch } from 'chokidar';
import type { ChokidarOptions, FSWatcher } from 'chokidar';

import type { FolderChange, FolderWatch, FolderWatcher } from '@application/workflow';
import { isUnwatched } from '@domain/files';
import type { Logger } from '@shared/logging/logger';

/** How a watcher is started — `chokidar.watch`, or a stand-in a suite controls. */
export type StartFolderWatch = (root: string, options: ChokidarOptions) => FSWatcher;

/** What each event of chokidar is, as a change of a file; the others are not one. */
const CHANGES: Readonly<Record<string, FolderChange['change']>> = {
  add: 'created',
  change: 'modified',
  unlink: 'deleted',
};

/** The patterns a `.gitignore` gives, as globs over a relative path — the simple ones; negations are not read. */
export function gitignoreGlobs(text: string): readonly string[] {
  return text
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('#') && !line.startsWith('!'))
    .flatMap((pattern) => {
      const bare = pattern.replace(/^\/+/, '').replace(/\/+$/, '');
      return pattern.startsWith('/')
        ? [bare, `${bare}/**`]
        : [bare, `**/${bare}`, `${bare}/**`, `**/${bare}/**`];
    });
}

function relativeOf(root: string, path: string): string {
  return relative(root, path).split(sep).join('/');
}

/**
 * The folders the workflows watch, over `chokidar` (plan 32, B-48): a watcher per workflow that is
 * on, alive with no connection (S-251). `.git`, `node_modules` and what the `.gitignore` of the folder
 * ignores never become a change (S-246). A folder that is missing, or goes away, ends the watch and
 * says so (S-247). The log says the folder and counts, never a file's content.
 */
export class ChokidarWorkflowFolderWatcher implements FolderWatcher {
  constructor(
    private readonly logger: Logger,
    private readonly start: StartFolderWatch = watch,
  ) {}

  watch(
    folder: string,
    onChanges: (changes: readonly FolderChange[]) => void,
    onLost: () => void,
  ): FolderWatch {
    if (!existsSync(folder)) {
      this.logger.warn(
        { op: 'workflow.watch', layer: 'adapter', folder },
        'a watched folder is missing',
      );
      queueMicrotask(onLost);
      return { close: () => undefined };
    }

    const ignore = this.ignored(folder);
    const watcher = this.start(folder, {
      ignored: (path: string) => {
        const relativePath = relativeOf(folder, path);
        return (
          relativePath !== '' &&
          (isUnwatched(relativePath) ||
            ignore.some((glob) => posix.matchesGlob(relativePath, glob)))
        );
      },
      ignoreInitial: true,
      followSymlinks: false,
      persistent: true,
    });
    this.logger.debug(
      { op: 'workflow.watch', layer: 'adapter', folder },
      'watching a folder for a workflow',
    );

    let open = true;
    const lost = (): void => {
      if (open) {
        open = false;
        void watcher.close();
        this.logger.warn(
          { op: 'workflow.watch', layer: 'adapter', folder },
          'a watched folder went away',
        );
        onLost();
      }
    };

    watcher.on('all', (event, path) => {
      if (event === 'unlinkDir' && path === folder) {
        lost();
        return;
      }
      const change = CHANGES[event];
      if (change !== undefined) {
        onChanges([{ path: relativeOf(folder, path), change }]);
      }
    });
    watcher.on('error', lost);
    watcher.on('raw', (event, name) => {
      if (event === 'rename' && name === basename(folder) && !existsSync(folder)) {
        lost();
      }
    });

    return {
      close: () => {
        open = false;
        void watcher.close();
      },
    };
  }

  private ignored(folder: string): readonly string[] {
    const file = join(folder, '.gitignore');
    return existsSync(file) ? gitignoreGlobs(readFileSync(file, 'utf8')) : [];
  }
}
