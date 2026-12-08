import type { WorkflowRun } from '@remote-claude/contracts';

import type { Clock } from '@domain/shared';
import {
  WorkflowRunExportTooLargeError,
  WorkflowRunExportUnrecordedError,
  WorkflowRunNotFoundError,
} from '@domain/workflow';
import type { DecisionDesk } from './ports/decision-desk.port';
import type { WorkflowTrail } from './ports/run-engine.port';
import type {
  ArchiveFile,
  ExportTarget,
  RunArchiveWriter,
  RunDocumentText,
  RunExportLimits,
  RunReportRenderer,
  RunSnapshot,
  RunSnapshots,
} from './ports/run-exchange.port';
import type { WorkflowExchangeCodec } from './ports/workflow-exchange.port';
import { runFileBase, runHeader, uniqueNames } from './run-header';
import { toRunRecord } from './run-record';

/** The forms one run is exported in (B-06…B-08). */
export const RUN_EXPORT_FORMATS = ['yaml', 'bundle', 'md'] as const;
export type RunExportFormat = (typeof RUN_EXPORT_FORMATS)[number];

const TYPES: Readonly<Record<RunExportFormat, string>> = {
  yaml: 'text/yaml; charset=utf-8',
  bundle: 'application/zip',
  md: 'text/markdown; charset=utf-8',
};

const EXTENSIONS: Readonly<Record<RunExportFormat, string>> = {
  yaml: '.run.yaml',
  bundle: '.zip',
  md: '.md',
};

/** What one export wrote: the file, its size as kept and how many runs — what the trail and the log say. */
export interface RunExported {
  readonly fileName: string;
  readonly bytes: number;
  readonly runs: number;
}

const encoder = new TextEncoder();

async function* once(bytes: Uint8Array): AsyncIterable<Uint8Array> {
  yield bytes;
}

/** The size of [text], in UTF-8. */
function sizeOf(text: string): number {
  return encoder.encode(text).byteLength;
}

/** Log names in a fixed order — what keeps the package the same bytes (D-06). */
function byName(a: { readonly name: string }, b: { readonly name: string }): number {
  return a.name < b.name ? -1 : a.name > b.name ? 1 : 0;
}

/**
 * Exporting runs (plan 33, F1, ADR-028): one run in three forms — its `run@1` text with a header in the
 * language of who asks, the package with the version that ran and the logs, or the report in Markdown
 * —, or many as a `.zip` of packages, counted before. Each run is read at one instant (B-05); the fact
 * `workflow.run.exported` is written **before** the first byte, and a trail that does not record
 * exports nothing (B-09).
 */
export class RunExport {
  constructor(
    private readonly snapshots: RunSnapshots,
    private readonly desk: DecisionDesk,
    private readonly codec: WorkflowExchangeCodec,
    private readonly report: RunReportRenderer,
    private readonly archive: RunArchiveWriter,
    private readonly text: RunDocumentText,
    private readonly limits: RunExportLimits,
    private readonly clock: Clock,
    private readonly trail: WorkflowTrail | null,
  ) {}

  /**
   * [runId] in [format], written to [target].
   *
   * @throws {WorkflowRunNotFoundError} none of [userId]'s — before any byte (S-07, S-32)
   * @throws {WorkflowRunExportUnrecordedError} the trail did not record — before any byte (S-34)
   */
  async one(
    runId: string,
    userId: string,
    format: RunExportFormat,
    locale: string | null,
    target: ExportTarget,
  ): Promise<RunExported> {
    const snapshot = await this.snapshots.open(runId, userId);
    if (snapshot === null) {
      throw new WorkflowRunNotFoundError(runId);
    }
    try {
      const record = await this.recordOf(snapshot, userId);
      const language = this.text.language(locale);
      const now = this.clock.now();
      const fileName = `${runFileBase(runId, record.workflow.name, snapshot.run.createdAt)}${EXTENSIONS[format]}`;
      const bytes = this.weight(record, snapshot);
      await this.recorded(userId, [runId], fileName, { format, count: 1, bytes });
      target.start({ fileName, contentType: TYPES[format] });
      await this.pour(this.contentOf(format, record, snapshot, language, now), target);
      return { fileName, bytes, runs: 1 };
    } finally {
      await snapshot.close();
    }
  }

  /**
   * [ids] as a `.zip` of one package each (B-10): counted before — over the ceilings, `422` with the
   * count (S-39, S-40); one id that is none of [userId]'s makes the whole request `404`, so the answer
   * never says which ids exist (S-42); the same id twice is one (S-43). One fact for all of them; each
   * package read in its own instant, in turn, as the `.zip` reaches it.
   *
   * @throws {WorkflowRunNotFoundError} @throws {WorkflowRunExportTooLargeError}
   * @throws {WorkflowRunExportUnrecordedError}
   */
  async many(
    ids: readonly string[],
    userId: string,
    locale: string | null,
    target: ExportTarget,
  ): Promise<RunExported> {
    const unique = [...new Set(ids)];
    const heads = await this.snapshots.heads(unique, userId);
    const missing = unique.find((id) => !heads.has(id));
    if (missing !== undefined) {
      throw new WorkflowRunNotFoundError(missing);
    }
    const found = unique.map((id) => ({
      id,
      head: heads.get(id) as NonNullable<ReturnType<typeof heads.get>>,
    }));
    const bytes = found.reduce((sum, run) => sum + run.head.size, 0);
    if (unique.length > this.limits.runs || bytes > this.limits.bytes) {
      throw new WorkflowRunExportTooLargeError({
        limit: this.limits.runs,
        count: unique.length,
        bytes,
        maxBytes: this.limits.bytes,
      });
    }
    const fileName = 'workflow-runs.zip';
    await this.recorded(userId, unique, fileName, { format: 'zip', count: unique.length, bytes });
    target.start({ fileName, contentType: TYPES.bundle });
    const language = this.text.language(locale);
    const names = uniqueNames(
      found.map((run) => runFileBase(run.id, run.head.workflowName, run.head.createdAt)),
      '.zip',
    );
    const files: ArchiveFile[] = found.map((run, index) => ({
      name: names[index] ?? `${run.id}.zip`,
      compress: false,
      content: () => this.packageOf(run.id, userId, language),
    }));
    await this.pour(this.archive.write(files, this.clock.now()), target);
    return { fileName, bytes, runs: unique.length };
  }

  /** The record of [snapshot], as the Text tab shows it, with where an imported one came from (D-28). */
  private async recordOf(snapshot: RunSnapshot, userId: string): Promise<WorkflowRun> {
    const decisions = await this.desk.read(
      userId,
      snapshot.run.decisions.map((link) => link.decisionId),
    );
    return toRunRecord(
      { run: snapshot.run, hash: snapshot.version.contentHash, decisions },
      this.clock.now(),
    );
  }

  /** The size of a run as kept: its record, the text of its version and its logs. */
  private weight(record: WorkflowRun, snapshot: RunSnapshot): number {
    return (
      sizeOf(JSON.stringify(record)) +
      sizeOf(snapshot.version.source) +
      snapshot.logs.reduce((sum, log) => sum + log.size, 0)
    );
  }

  private contentOf(
    format: RunExportFormat,
    record: WorkflowRun,
    snapshot: RunSnapshot,
    language: string,
    now: Date,
  ): AsyncIterable<Uint8Array> {
    switch (format) {
      case 'yaml':
        return once(encoder.encode(this.runText(record, language, now)));
      case 'md':
        return once(encoder.encode(this.report.render(record, language, now)));
      default:
        return this.bundleOf(record, snapshot, language);
    }
  }

  /** `run@1` with its header — the instant of the export only outside a package (D-06). */
  private runText(record: WorkflowRun, language: string, exportedAt: Date | null): string {
    return `${runHeader(record, this.text, language, exportedAt)}${this.codec.runText(record)}`;
  }

  /**
   * The package (B-07): `run.yaml`, `workflow.yaml` byte for byte, and `logs/<name>.log` in the order
   * of their names, every entry stamped with when the run was created — the same run, the same bytes.
   */
  private bundleOf(
    record: WorkflowRun,
    snapshot: RunSnapshot,
    language: string,
  ): AsyncIterable<Uint8Array> {
    const files: ArchiveFile[] = [
      {
        name: 'run.yaml',
        compress: true,
        content: () => once(encoder.encode(this.runText(record, language, null))),
      },
      {
        name: 'workflow.yaml',
        compress: true,
        content: () => once(encoder.encode(snapshot.version.source)),
      },
      ...[...snapshot.logs].sort(byName).map((log) => ({
        name: `logs/${log.name}.log`,
        compress: true,
        content: () => snapshot.log(log.name),
      })),
    ];
    return this.archive.write(files, snapshot.run.createdAt);
  }

  /** The package of [id], streamed inside its own snapshot, when the `.zip` of many reaches it. */
  private async *packageOf(
    id: string,
    userId: string,
    language: string,
  ): AsyncIterable<Uint8Array> {
    const snapshot = await this.snapshots.open(id, userId);
    if (snapshot === null) {
      // Removed after it was counted — the `.zip` is cut, and the log says why.
      throw new WorkflowRunNotFoundError(id);
    }
    try {
      yield* this.bundleOf(await this.recordOf(snapshot, userId), snapshot, language);
    } finally {
      await snapshot.close();
    }
  }

  /** [content] into [target], a piece at a time, until it ends or the client goes (S-35). */
  private async pour(content: AsyncIterable<Uint8Array>, target: ExportTarget): Promise<void> {
    for await (const chunk of content) {
      if (target.gone) {
        return;
      }
      await target.write(chunk);
    }
  }

  /** The fact, before the first byte; a trail that does not record exports nothing (S-33, S-34). */
  private async recorded(
    userId: string,
    ids: readonly string[],
    fileName: string,
    details: Readonly<Record<string, string | number>>,
  ): Promise<void> {
    try {
      await this.trail?.record({
        userId,
        kind: 'workflow.run.exported',
        subjectId: ids.join(',').slice(0, 500),
        subjectLabel: fileName,
        details: { ...details, ids: ids.join(',').slice(0, 2_000) },
        at: this.clock.now(),
      });
    } catch (cause) {
      throw new WorkflowRunExportUnrecordedError(cause);
    }
  }
}
