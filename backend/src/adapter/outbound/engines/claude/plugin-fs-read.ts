import { promises as fs } from 'node:fs';
import path from 'node:path';

import { WorkspacePath } from '@domain/workspace';

/** A plugin's manifest, `.mcp.json` or hooks file larger than this is not read (plan 13, B-27). */
export const MAX_PLUGIN_FILE_BYTES = 65_536;

/**
 * Reads a JSON file within [root], refusing one above [maxBytes] or one a symlink would carry
 * outside of it (plan 13, B-27; B-47 reuses this for a marketplace's own manifest, with a ceiling of
 * its own — a catalogue lists hundreds of plugins). `undefined` when nothing is at that path.
 */
export async function readJsonWithin(
  root: string,
  relativeSegments: readonly string[],
  maxBytes: number = MAX_PLUGIN_FILE_BYTES,
): Promise<unknown> {
  const filePath = path.join(root, ...relativeSegments);

  const stat = await fs.lstat(filePath).catch(() => null);
  if (stat === null) {
    return undefined;
  }
  if (stat.size > maxBytes) {
    throw new Error('file too large');
  }

  const real = await fs.realpath(filePath);
  if (!WorkspacePath.create(real).isWithin(WorkspacePath.create(root))) {
    throw new Error('escapes plugin root');
  }

  const raw = await fs.readFile(real, 'utf8');
  return JSON.parse(raw);
}
