import { Readable } from 'node:stream';

import { fromBuffer } from 'yauzl';
import type { Entry, ZipFile as ReadZip } from 'yauzl';
import { ZipFile } from 'yazl';

import type { ArchiveEntry, ArchiveLimits, WorkflowArchives } from '@application/workflow';
import { WorkflowImportTooLargeError, WorkflowImportUnsupportedError } from '@domain/workflow';

/** The open zip of [bytes] — or the refusal of a file that is not one. */
function open(bytes: Uint8Array): Promise<ReadZip> {
  return new Promise((resolve, reject) => {
    fromBuffer(
      Buffer.from(bytes),
      { lazyEntries: true, decodeStrings: true, validateEntrySizes: true },
      (error, zip) => {
        if (error !== null || zip === undefined) {
          reject(new WorkflowImportUnsupportedError('notYaml', null));
          return;
        }
        resolve(zip);
      },
    );
  });
}

/**
 * What `yauzl` refusing an entry means: a name that would leave the archive — absolute, a drive, a
 * `..`, a backslash (`unsafeEntry`, S-177), which it checks itself before the entry is handed over —,
 * or no zip at all.
 */
export function refusalOf(error: Error): WorkflowImportUnsupportedError {
  return /absolute path|invalid relative path|invalid characters in fileName/.test(error.message)
    ? new WorkflowImportUnsupportedError('unsafeEntry', null)
    : new WorkflowImportUnsupportedError('notYaml', null);
}

/** What reading one archive has used so far. */
interface Budget {
  entries: number;
  bytes: number;
}

/**
 * The `.zip` of an exchange of workflows (plan 32, B-32, B-33): written with `yazl`; read with
 * `yauzl`, entry by entry, under the ceilings of D-30 — the size **counted while it expands**,
 * never taken from the zip's own headers (S-176), and an entry that would leave the archive refusing
 * the whole file (S-177). Directories are skipped.
 */
export class ZipWorkflowArchives implements WorkflowArchives {
  async unzip(bytes: Uint8Array, limits: ArchiveLimits): Promise<readonly ArchiveEntry[]> {
    const zip = await open(bytes);
    const budget: Budget = { entries: 0, bytes: 0 };
    try {
      return await this.entries(zip, limits, budget);
    } finally {
      zip.close();
    }
  }

  zip(files: readonly { readonly name: string; readonly text: string }[]): Promise<Uint8Array> {
    const zip = new ZipFile();
    for (const file of files) {
      zip.addBuffer(Buffer.from(file.text, 'utf8'), file.name);
    }
    zip.end();
    return collect(Readable.from(zip.outputStream), Number.POSITIVE_INFINITY, () => undefined);
  }

  private entries(
    zip: ReadZip,
    limits: ArchiveLimits,
    budget: Budget,
  ): Promise<readonly ArchiveEntry[]> {
    return new Promise((resolve, reject) => {
      const read: ArchiveEntry[] = [];
      zip.on('error', (error: Error) => {
        reject(refusalOf(error));
      });
      zip.on('end', () => {
        resolve(read);
      });
      zip.on('entry', (entry: Entry) => {
        this.entry(zip, entry, limits, budget)
          .then((one) => {
            if (one !== null) {
              read.push(one);
            }
            zip.readEntry();
          })
          .catch(reject);
      });
      zip.readEntry();
    });
  }

  private async entry(
    zip: ReadZip,
    entry: Entry,
    limits: ArchiveLimits,
    budget: Budget,
  ): Promise<ArchiveEntry | null> {
    budget.entries += 1;
    if (budget.entries > limits.entries) {
      throw new WorkflowImportTooLargeError('entries', limits.entries);
    }
    if (entry.fileName.endsWith('/')) {
      return null;
    }
    const stream = await new Promise<Readable>((resolve, reject) => {
      zip.openReadStream(entry, (error, opened) => {
        if (error !== null || opened === undefined) {
          reject(new WorkflowImportUnsupportedError('notYaml', entry.fileName));
          return;
        }
        resolve(opened);
      });
    });
    const bytes = await collect(stream, limits.unzippedBytes - budget.bytes, () => {
      throw new WorkflowImportTooLargeError('unzipped', limits.unzippedBytes);
    });
    budget.bytes += bytes.byteLength;
    return { name: entry.fileName, bytes };
  }
}

/** Every byte of [stream], stopped — and [over] called — once past [room]. */
function collect(stream: Readable, room: number, over: () => void): Promise<Uint8Array> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    let size = 0;
    stream.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size > room) {
        stream.destroy();
        try {
          over();
        } catch (error) {
          reject(error as Error);
        }
        return;
      }
      chunks.push(chunk);
    });
    stream.on('error', () => {
      reject(new WorkflowImportUnsupportedError('notYaml', null));
    });
    stream.on('end', () => {
      resolve(new Uint8Array(Buffer.concat(chunks)));
    });
  });
}
