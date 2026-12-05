import { logger } from '@/shared/logging/logger';
import { fileNamed } from '../lib/file-named';
import { locateFiles } from '../services/search.service';

/**
 * Where in the folder the file a text names is — `null` when the locator knows of none.
 *
 * A name the agent writes is not always a path from the folder of the tab: a bare
 * `application-local.yml`, or `src/main/app.ts` from a module deeper down. The locator of Quick
 * Open finds it wherever it is; the ignored files are asked for only when the rest has no such file,
 * so a `node_modules` copy never wins over the project's own.
 *
 * @param prefer the tab's open and recent files, which win a tie
 */
export async function findFile(
  folder: string,
  path: string,
  prefer: readonly string[],
): Promise<string | null> {
  for (const includeIgnored of [false, true]) {
    const { entries } = await locateFiles(folder, {
      query: path,
      kinds: ['file'],
      prefer,
      includeIgnored,
    });
    const found = fileNamed(path, entries);

    if (found !== null) {
      logger.debug({ op: 'search.findFile', folder, path, found }, 'file of a name found');
      return found;
    }
  }

  logger.debug({ op: 'search.findFile', folder, path }, 'no file of the folder has this name');
  return null;
}
