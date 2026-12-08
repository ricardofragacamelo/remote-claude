import type { Readable } from 'node:stream';
import { crc32 } from 'node:zlib';

import { fromBuffer } from 'yauzl';
import type { Entry, ZipFile } from 'yauzl';

import { eachEntry } from './zip-entries';

import type {
  ImportArchive,
  PackageFiles,
  ReadPackage,
  RunArchiveReader,
  RunImportLimits,
} from '@application/workflow';
import {
  isRunLogName,
  WorkflowRunImportMediaTypeError,
  WorkflowRunImportRejectedError,
} from '@domain/workflow';
import type { RunImportRule } from '@domain/workflow';

/** An entry of a zip, read. */
interface ReadEntry {
  readonly name: string;
  readonly bytes: Uint8Array;
  readonly directory: boolean;
}

/** What reading one file has used so far — the ceilings are of the whole file (D-15). */
interface Budget {
  entries: number;
  bytes: number;
}

/** File type bits of the external attributes of a Unix entry: a symbolic link. */
const SYMLINK = 0o120000;
const FILE_TYPE = 0o170000;

/** How much of a file is looked at to tell text from binary. */
const SNIFF_BYTES = 8_192;

const LOG_ENTRY = /^logs\/(.+)\.log$/;
const PACKAGE_ENTRY = /^[^/]+\.zip$/i;

/** Where an entry goes in the layout of a package (S-63) — or `outside` it. */
function placeOf(
  entry: ReadEntry,
): 'run' | 'workflow' | 'folder' | 'outside' | { readonly log: string } {
  if (entry.name === 'run.yaml' || entry.name === 'workflow.yaml') {
    return entry.name === 'run.yaml' ? 'run' : 'workflow';
  }
  if (entry.directory) {
    return entry.name === 'logs/' ? 'folder' : 'outside';
  }
  const log = LOG_ENTRY.exec(entry.name)?.[1];
  return log !== undefined && isRunLogName(log) ? { log } : 'outside';
}

function rejected(rule: RunImportRule, field: string): WorkflowRunImportRejectedError {
  return new WorkflowRunImportRejectedError([{ rule, field }]);
}

/** A zip by its signature: a local file header, or the end of an empty archive. */
function isZip(bytes: Uint8Array): boolean {
  return (
    bytes.byteLength >= 4 &&
    bytes[0] === 0x50 &&
    bytes[1] === 0x4b &&
    ((bytes[2] === 0x03 && bytes[3] === 0x04) || (bytes[2] === 0x05 && bytes[3] === 0x06))
  );
}

/** Text: no NUL where it starts, and valid UTF-8 all through. */
function isText(bytes: Uint8Array): boolean {
  if (bytes.subarray(0, SNIFF_BYTES).includes(0)) {
    return false;
  }
  try {
    new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    return true;
  } catch {
    return false;
  }
}

/** The rule [name] breaks before anything of it is read — `null` for a name that stays inside. */
function unsafeName(name: string, entry: Entry): RunImportRule | null {
  if (name.startsWith('/') || /^[A-Za-z]:/.test(name)) {
    return 'absolutePath';
  }
  if (name.includes('\\')) {
    return 'backslash';
  }
  if (name.split('/').includes('..')) {
    return 'parentPath';
  }
  return ((entry.externalFileAttributes >>> 16) & FILE_TYPE) === SYMLINK ? 'symlink' : null;
}

function open(bytes: Uint8Array): Promise<ZipFile> {
  return new Promise((resolve, reject) => {
    fromBuffer(
      Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength),
      {
        lazyEntries: true,
        decodeStrings: false,
        validateEntrySizes: false,
        strictFileNames: false,
      },
      (error, zip) => {
        if (error !== null || zip === undefined) {
          reject(rejected('corrupt', ''));
          return;
        }
        resolve(zip);
      },
    );
  });
}

function streamOf(zip: ZipFile, entry: Entry, name: string): Promise<Readable> {
  return new Promise((resolve, reject) => {
    zip.openReadStream(entry, (error, stream) => {
      if (error !== null || stream === undefined) {
        reject(rejected('corrupt', name));
        return;
      }
      resolve(stream);
    });
  });
}

/**
 * The packages of an import of runs read as hostile input (plan 33, B-12; ADR-028): the type by the
 * content — a zip by its signature, or UTF-8 text —, never the extension (S-56, S-57); a zip read
 * entry by entry with `yauzl`, every name checked before a byte of it is read — absolute, `..`,
 * backslash, symbolic link, repeated (S-60…S-64) —, every size **measured while it expands** against
 * the ceilings of the entry, of the file and of the ratio, never taken from the headers (S-66, S-67),
 * the count of entries bounded (S-68), and each entry's CRC checked (S-69). A refusal says the rule and
 * the entry, never a byte of it (S-70). A zip whose entries are zips is many packages, each with the
 * same rules and the ceilings of the whole (D-15); one refused does not refuse the others.
 */
export class YauzlRunArchiveReader implements RunArchiveReader {
  async read(fileName: string, bytes: Uint8Array, limits: RunImportLimits): Promise<ImportArchive> {
    if (isZip(bytes)) {
      return this.zip(fileName, bytes, limits);
    }
    if (!isText(bytes)) {
      throw new WorkflowRunImportMediaTypeError(fileName);
    }
    const files: PackageFiles = {
      run: bytes,
      workflow: null,
      logs: new Map(),
      bytes: bytes.byteLength,
    };
    return { kind: 'one', package: { fileName, files } };
  }

  private async zip(
    fileName: string,
    bytes: Uint8Array,
    limits: RunImportLimits,
  ): Promise<ImportArchive> {
    const budget: Budget = { entries: 0, bytes: 0 };
    const entries = await this.entries(bytes, limits, budget);
    const files = entries.filter((entry) => !entry.directory);
    if (files.length > 0 && files.every((entry) => PACKAGE_ENTRY.test(entry.name))) {
      const packages: ReadPackage[] = [];
      for (const entry of files) {
        packages.push(await this.inner(entry, limits, budget));
      }
      return { kind: 'many', packages };
    }
    return { kind: 'one', package: this.bundle(fileName, entries) };
  }

  /** A package of a `.zip` of many — refused alone, never refusing the others (S-84, S-95). */
  private async inner(
    entry: ReadEntry,
    limits: RunImportLimits,
    budget: Budget,
  ): Promise<ReadPackage> {
    try {
      if (!isZip(entry.bytes)) {
        throw rejected('notZip', entry.name);
      }
      return this.bundle(entry.name, await this.entries(entry.bytes, limits, budget));
    } catch (error) {
      if (error instanceof WorkflowRunImportRejectedError) {
        return { fileName: entry.name, refused: error };
      }
      throw error;
    }
  }

  /** The layout of one package (S-63, S-65): `run.yaml`, `workflow.yaml`, `logs/<name>.log` — nothing else. */
  private bundle(fileName: string, entries: readonly ReadEntry[]): ReadPackage {
    const rejections: { rule: RunImportRule; field: string }[] = [];
    const logs = new Map<string, Uint8Array>();
    let run: Uint8Array | null = null;
    let workflow: Uint8Array | null = null;
    let bytes = 0;
    for (const entry of entries) {
      bytes += entry.bytes.byteLength;
      const place = placeOf(entry);
      if (place === 'run') {
        run = entry.bytes;
      } else if (place === 'workflow') {
        workflow = entry.bytes;
      } else if (place === 'outside') {
        rejections.push({ rule: 'outsideLayout', field: entry.name });
      } else if (place !== 'folder') {
        logs.set(place.log, entry.bytes);
      }
    }
    if (run === null) {
      rejections.push({ rule: 'missingRun', field: 'run.yaml' });
    }
    if (rejections.length > 0 || run === null) {
      return { fileName, refused: new WorkflowRunImportRejectedError(rejections) };
    }
    return { fileName, files: { run, workflow, logs, bytes } };
  }

  /** Every entry of the zip of [bytes], read under the ceilings — or the rule it broke, at once. */
  private async entries(
    bytes: Uint8Array,
    limits: RunImportLimits,
    budget: Budget,
  ): Promise<readonly ReadEntry[]> {
    const zip = await open(bytes);
    const seen = new Set<string>();
    try {
      return await eachEntry(
        zip,
        (entry) => this.entry(zip, entry, limits, budget, seen),
        () => rejected('corrupt', ''),
      );
    } finally {
      zip.close();
    }
  }

  private async entry(
    zip: ZipFile,
    entry: Entry,
    limits: RunImportLimits,
    budget: Budget,
    seen: Set<string>,
  ): Promise<ReadEntry> {
    const name = Buffer.from(entry.fileName as unknown as Uint8Array).toString('utf8');
    const unsafe = unsafeName(name, entry);
    if (unsafe !== null) {
      throw rejected(unsafe, name);
    }
    if (seen.has(name)) {
      throw rejected('duplicateEntry', name);
    }
    seen.add(name);
    budget.entries += 1;
    if (budget.entries > limits.entries) {
      throw rejected('tooManyEntries', name);
    }
    if (name.endsWith('/')) {
      return { name, bytes: new Uint8Array(0), directory: true };
    }
    const content = await this.expanded(
      await streamOf(zip, entry, name),
      entry,
      name,
      limits,
      budget,
    );
    return { name, bytes: content, directory: false };
  }

  /** The bytes of one entry, counted as they expand: stopped at the first ceiling passed. */
  private expanded(
    stream: Readable,
    entry: Entry,
    name: string,
    limits: RunImportLimits,
    budget: Budget,
  ): Promise<Uint8Array> {
    const ratioCeiling = limits.ratio * Math.max(entry.compressedSize, 1);
    return new Promise((resolve, reject) => {
      const chunks: Buffer[] = [];
      let size = 0;
      let crc = 0;
      const stop = (rule: RunImportRule): void => {
        stream.destroy();
        reject(rejected(rule, name));
      };
      stream.on('data', (chunk: Buffer) => {
        size += chunk.length;
        budget.bytes += chunk.length;
        if (size > limits.entryBytes) {
          stop('entryTooLarge');
        } else if (budget.bytes > limits.unzippedBytes) {
          stop('totalTooLarge');
        } else if (size > ratioCeiling) {
          stop('compressionRatio');
        } else {
          crc = crc32(chunk, crc);
          chunks.push(chunk);
        }
      });
      stream.on('error', () => {
        reject(rejected('corrupt', name));
      });
      stream.on('end', () => {
        if (crc >>> 0 !== entry.crc32 >>> 0) {
          reject(rejected('corrupt', name));
          return;
        }
        resolve(new Uint8Array(Buffer.concat(chunks)));
      });
    });
  }
}
