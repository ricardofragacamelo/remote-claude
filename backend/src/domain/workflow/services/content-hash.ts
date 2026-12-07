import { createHash } from 'node:crypto';

/** The hash of the text of a version (§17.2): `sha256:` and the hex of its bytes — what activation checks. */
export function contentHashOf(source: string): string {
  return `sha256:${createHash('sha256').update(source, 'utf8').digest('hex')}`;
}
