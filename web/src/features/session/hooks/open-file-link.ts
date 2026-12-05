import { openAndRecentFiles, openFile } from '@/features/editor';
import { findFile } from '@/features/search';
import { logger } from '@/shared/logging/logger';
import type { FileLink } from '../lib/file-links';

/**
 * Opens the file a name of the agent's answer points at, at its line (plan 08, B-16) — wherever in
 * the folder it is. The agent writes `application-local.yml` for a file three modules down, or a
 * path from the module it worked in: read from the root of the folder, either opens nothing. The
 * locator finds the file first; when it knows of none, or cannot answer, the path opens as written,
 * and the editor says the file is not there.
 */
export async function openFileLink(folder: string, link: FileLink): Promise<void> {
  const found = await findFile(folder, link.path, openAndRecentFiles(folder)).catch(
    (error: unknown) => {
      logger.warn(
        { op: 'session.openFileLink', folder, path: link.path, err: String(error) },
        'the file of a link could not be looked for; opening the path as written',
      );
      return null;
    },
  );

  openFile(folder, found ?? link.path, link.line === null ? {} : { line: link.line });
}
