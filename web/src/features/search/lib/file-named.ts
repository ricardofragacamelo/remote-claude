import type { LocateEntry } from '../types/search';

/**
 * The file of the folder a path a text names is — out of what the locator found for it.
 *
 * The path itself, when the folder has it; otherwise the first file whose path ends with it, whole
 * segments only: `application.yml` is `api/src/application.yml`, never `api/my-application.yml`. The
 * locator's own order picks among several — its best match, the tab's open and recent files first.
 */
export function fileNamed(path: string, entries: readonly LocateEntry[]): string | null {
  const files = entries.filter((entry) => entry.kind === 'file');

  if (files.some((entry) => entry.path === path)) {
    return path;
  }
  return files.find((entry) => entry.path.endsWith(`/${path}`))?.path ?? null;
}
