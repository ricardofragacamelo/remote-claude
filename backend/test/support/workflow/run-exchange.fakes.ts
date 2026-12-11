import { fromBuffer } from 'yauzl';
import type { Entry } from 'yauzl';

import type {
  ExportTarget,
  OpenRunSnapshot,
  RunDecisionFact,
  RunExportHead,
  RunLogEntry,
  RunSnapshots,
  StoredRun,
} from '@application/workflow';

/** A run in memory, as a snapshot would read it. */
export interface MemoryRun {
  readonly run: StoredRun;
  readonly source: string;
  readonly logs: Readonly<Record<string, { readonly text: string; readonly truncated?: boolean }>>;
}

/** Snapshots over runs in memory — and how many are open, to prove each one closes. */
export class MemorySnapshots implements RunSnapshots {
  opened = 0;
  readonly runs = new Map<string, MemoryRun>();

  add(run: MemoryRun): this {
    this.runs.set(run.run.id, run);
    return this;
  }

  open(runId: string, userId: string): Promise<OpenRunSnapshot | null> {
    const found = this.runs.get(runId);
    if (found === undefined || found.run.userId !== userId) {
      return Promise.resolve(null);
    }
    this.opened += 1;
    const logs: RunLogEntry[] = Object.entries(found.logs).map(([name, log]) => ({
      name,
      size: Buffer.byteLength(log.text),
      truncated: log.truncated ?? false,
    }));
    return Promise.resolve({
      run: found.run,
      version: { source: found.source, contentHash: 'sha256:v' },
      logs,
      log: async function* (name: string) {
        const text = found.logs[name]?.text ?? '';
        for (let at = 0; at < text.length; at += 4) {
          yield new Uint8Array(Buffer.from(text.slice(at, at + 4)));
        }
      },
      close: () => {
        this.opened -= 1;
        return Promise.resolve();
      },
    });
  }

  heads(ids: readonly string[], userId: string): Promise<ReadonlyMap<string, RunExportHead>> {
    const heads = new Map<string, RunExportHead>();
    for (const id of ids) {
      const found = this.runs.get(id);
      if (found !== undefined && found.run.userId === userId) {
        heads.set(id, {
          workflowName: found.run.workflowName,
          createdAt: found.run.createdAt,
          size: 100,
        });
      }
    }
    return Promise.resolve(heads);
  }
}

/** A target that keeps what it was given, and goes away after [goneAfter] pieces. */
export class MemoryTarget implements ExportTarget {
  file: { fileName: string; contentType: string } | null = null;
  readonly chunks: Uint8Array[] = [];

  constructor(private readonly goneAfter = Number.POSITIVE_INFINITY) {}

  get gone(): boolean {
    return this.chunks.length >= this.goneAfter;
  }

  start(file: { fileName: string; contentType: string }): void {
    this.file = file;
  }

  write(chunk: Uint8Array): Promise<void> {
    this.chunks.push(chunk);
    return Promise.resolve();
  }

  bytes(): Buffer {
    return Buffer.concat(this.chunks);
  }

  text(): string {
    return this.bytes().toString('utf8');
  }
}

/** A desk in memory that knows [facts]. */
export function memoryDesk(facts: readonly RunDecisionFact[] = []) {
  return {
    open: () => Promise.reject(new Error('not here')),
    supersede: () => Promise.resolve(),
    read: (_userId: string, ids: readonly string[]) =>
      Promise.resolve(facts.filter((fact) => ids.includes(fact.id))),
  };
}

/** The entries of a zip — name, bytes and instant —, in their order. */
export function unzipped(bytes: Buffer): Promise<{ name: string; bytes: Buffer; mtime: Date }[]> {
  return new Promise((resolve, reject) => {
    fromBuffer(bytes, { lazyEntries: true }, (error, zip) => {
      if (error !== null || zip === undefined) {
        reject(error ?? new Error('no zip'));
        return;
      }
      const entries: { name: string; bytes: Buffer; mtime: Date }[] = [];
      zip.on('entry', (entry: Entry) => {
        zip.openReadStream(entry, (failure, stream) => {
          if (failure !== null || stream === undefined) {
            reject(failure ?? new Error('no stream'));
            return;
          }
          const chunks: Buffer[] = [];
          stream.on('data', (chunk: Buffer) => chunks.push(chunk));
          stream.on('end', () => {
            entries.push({
              name: entry.fileName,
              bytes: Buffer.concat(chunks),
              mtime: entry.getLastModDate(),
            });
            zip.readEntry();
          });
        });
      });
      zip.on('end', () => {
        resolve(entries);
      });
      zip.readEntry();
    });
  });
}
