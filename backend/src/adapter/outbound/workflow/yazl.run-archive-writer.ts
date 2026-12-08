import { Readable } from 'node:stream';

import { ZipFile } from 'yazl';

import type { ArchiveFile, RunArchiveWriter } from '@application/workflow';

/** Regular file, `rw-r--r--` — fixed, so the same files give the same bytes. */
const FILE_MODE = 0o100644;

/**
 * The `.zip` of an export of runs (plan 33, B-07), written by `yazl` as it goes: each entry is read
 * only when the archive reaches it and flows through with back-pressure — never the whole package in
 * memory, nor in a file of the backend (S-22). Every entry carries the same instant and mode, in the
 * order given: the same files make the same bytes (D-06, S-21). A file whose content fails cuts the
 * archive with that error.
 */
export class YazlRunArchiveWriter implements RunArchiveWriter {
  async *write(files: readonly ArchiveFile[], mtime: Date): AsyncIterable<Uint8Array> {
    const zip = new ZipFile();
    const output = zip.outputStream as Readable;
    for (const file of files) {
      const content = Readable.from(file.content());
      content.on('error', (error: Error) => {
        output.destroy(error);
      });
      zip.addReadStream(content, file.name, { mtime, mode: FILE_MODE, compress: file.compress });
    }
    zip.end();
    for await (const chunk of output) {
      yield new Uint8Array(chunk as Buffer);
    }
  }
}
