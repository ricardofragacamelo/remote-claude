import { createHash } from 'node:crypto';

import { parseDocument } from 'yaml';

import type {
  WorkflowRun,
  WorkflowRunImportPackage,
  WorkflowRunImportRefusal,
  WorkflowRunImportWarning,
} from '@remote-claude/contracts';

import type { Clock, IdGenerator } from '@domain/shared';
import {
  truncateLog,
  WorkflowRunAlreadyImportedError,
  WorkflowRunImportRejectedError,
  WorkflowRunImportUnsupportedError,
} from '@domain/workflow';
import type { RunImportRule } from '@domain/workflow';
import type { WorkflowTrail } from './ports/run-engine.port';
import type {
  ImportedLog,
  PackageFiles,
  ReadPackage,
  RunArchiveReader,
  RunImportLimits,
  RunImportNotices,
  RunImportStore,
  RunRecordSchema,
} from './ports/run-import.port';
import type { NewVersion } from './ports/workflow.repository';
import type { WorkflowValidator } from './validate-workflow';
import { versionDraft } from './workflow-definitions.use-cases';

/** The format this installation reads — and the prefix of every version of it. */
const RUN_FORMAT = 'remote-claude/run@1';
const RUN_FORMAT_PREFIX = 'remote-claude/run@';

/** How many problems a refusal lists — the rest are the same kind. */
const DETAILS_LIMIT = 100;

/** How many YAML aliases a record may expand — past it, it is an attack, not a record (S-74). */
const MAX_ALIASES = 100;

/** An uploaded file of an import. */
export interface RunImportUpload {
  readonly fileName: string;
  readonly bytes: Uint8Array;
}

/** What importing one package did (B-15). */
export interface RunImportResult {
  readonly fileName: string;
  readonly created: { readonly runId: string } | null;
  readonly refused: WorkflowRunImportRefusal | null;
}

/** A refused import, as the diagnostic lists the recent ones — never a content (B-18). */
export interface RefusedRunImport {
  readonly userId: string;
  readonly code: string;
  readonly bytes: number;
  readonly at: Date;
}

/** How many refused imports the diagnostic keeps. */
const RECENT_REFUSALS = 20;

/** One package, checked: what it would write, and what it warns of. */
interface Prepared {
  readonly fileName: string;
  readonly record: WorkflowRun;
  readonly files: PackageFiles;
  readonly hash: string;
  readonly logs: ReadonlyMap<string, ImportedLog>;
  readonly workflow: string | null;
  readonly warnings: readonly WorkflowRunImportWarning[];
  readonly existing: {
    readonly relation: 'sameContent' | 'sameOrigin';
    readonly runId: string;
  } | null;
}

type Outcome =
  | { readonly fileName: string; readonly prepared: Prepared }
  | { readonly fileName: string; readonly error: Error & { readonly code: string } };

/** [value] as JSON with its keys sorted — the same record, the same text (D-12). */
function canonical(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map(canonical).join(',')}]`;
  }
  if (typeof value === 'object' && value !== null) {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, entry]) => entry !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([key, entry]) => `${JSON.stringify(key)}:${canonical(entry)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

/** The hash of a record, parsed: neither its header nor its formatting count (S-91). */
export function recordHashOf(record: unknown): string {
  return `sha256:${createHash('sha256').update(canonical(record)).digest('hex')}`;
}

function textOf(bytes: Uint8Array, field: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new WorkflowRunImportRejectedError([{ rule: 'notText', field }]);
  }
}

/** [text] as a YAML value — or the refusal of a text that is not YAML, or expands without end. */
function yamlOf(text: string, field: string): unknown {
  const document = parseDocument(text, { uniqueKeys: true });
  if (document.errors.length > 0) {
    throw new WorkflowRunImportRejectedError([{ rule: 'notYaml', field }]);
  }
  try {
    return document.toJS({ maxAliasCount: MAX_ALIASES });
  } catch {
    throw new WorkflowRunImportRejectedError([{ rule: 'notYaml', field }]);
  }
}

const DECIMAL = /^-?\d{1,11}(\.\d{1,9})?$/;

/** Whether [value] is an instant a database keeps. */
function isInstant(value: unknown): boolean {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/**
 * What the schema cannot say and the database would refuse (B-13): every instant one, every amount a
 * decimal, every entry of the timeline its own `seq` — each a problem at its path, never a `500`.
 */
export function coherenceIssues(record: WorkflowRun): string[] {
  const fields: string[] = [];
  const instant = (value: unknown, field: string, nullable = true) => {
    if (!((nullable && value === null) || isInstant(value))) {
      fields.push(field);
    }
  };
  const decimal = (value: unknown, field: string) => {
    if (!(value === null || (typeof value === 'string' && DECIMAL.test(value)))) {
      fields.push(field);
    }
  };
  instant(record.trigger.at, '/trigger/at', false);
  instant(record.startedAt, '/startedAt');
  instant(record.finishedAt, '/finishedAt');
  decimal(record.cost.amount, '/cost/amount');
  decimal(record.limits.maxCostUsd, '/limits/maxCostUsd');
  const seqs = new Set<number>();
  record.steps.forEach((step, index) => {
    instant(step.startedAt, `/steps/${String(index)}/startedAt`);
    instant(step.finishedAt, `/steps/${String(index)}/finishedAt`);
    decimal(step.cost, `/steps/${String(index)}/cost`);
    if (seqs.has(step.seq)) {
      fields.push(`/steps/${String(index)}/seq`);
    }
    seqs.add(step.seq);
  });
  record.remediations.forEach((remediation, index) => {
    instant(remediation.at, `/remediations/${String(index)}/at`, false);
  });
  record.decisions.forEach((decision, index) => {
    instant(decision.at, `/decisions/${String(index)}/at`);
  });
  return fields;
}

/** What [hash] relates to among the imports of the same origin (D-13). */
function existingOf(
  imports: readonly { readonly runId: string; readonly contentHash: string }[],
  hash: string,
): Prepared['existing'] {
  const same = imports.find((existing) => existing.contentHash === hash);
  if (same !== undefined) {
    return { relation: 'sameContent', runId: same.runId };
  }
  const other = imports[0];
  return other === undefined ? null : { relation: 'sameOrigin', runId: other.runId };
}

/** Every `log` a step names — of its error or of its output (B-13). */
function referencedLogs(record: WorkflowRun): Set<string> {
  const names = new Set<string>();
  for (const step of record.steps) {
    for (const holder of [step.error as unknown, step.output as unknown]) {
      const log = (holder as { log?: unknown } | null)?.log;
      if (typeof log === 'string') {
        names.add(log);
      }
    }
  }
  return names;
}

/** The names of the steps of [workflow], when it reads as one. */
function stepsOf(workflow: string): Set<string> | null {
  try {
    const steps = (yamlOf(workflow, 'workflow.yaml') as { steps?: unknown } | null)?.steps;
    return typeof steps === 'object' && steps !== null ? new Set(Object.keys(steps)) : null;
  } catch {
    return null;
  }
}

function refusalOf(error: Error & { readonly code: string }): WorkflowRunImportRefusal {
  const params = (error as { params?: Readonly<Record<string, unknown>> }).params ?? {};
  const details = (error as { details?: readonly { field: string; rule: string }[] }).details ?? [];
  return { code: error.code, params: { ...params }, details: [...details] };
}

/** An error an import refuses a package with — not a fault of ours. */
function isRefusal(error: unknown): error is Error & { readonly code: string } {
  return (
    error instanceof WorkflowRunImportRejectedError ||
    error instanceof WorkflowRunImportUnsupportedError ||
    error instanceof WorkflowRunAlreadyImportedError
  );
}

/**
 * Importing runs (plan 33, F2, ADR-028): a file read as hostile input (B-12), each package checked
 * against the strict schema of `run@1` and against itself (B-13), previewed with nothing written —
 * not even the file, which the confirmation sends again (B-14, D-11) —, and written idempotently by
 * the hash of its record, never over a run that exists (B-15). The imported run is inert: it is
 * written in the state it had, and the engine, the box and the controls leave it alone (B-16). A
 * success is a fact of the trail; a refusal is kept for the diagnostic, never its content (B-18).
 */
export class RunImport {
  private readonly refusals: RefusedRunImport[] = [];

  constructor(
    private readonly reader: RunArchiveReader,
    private readonly schema: RunRecordSchema,
    private readonly validator: WorkflowValidator,
    private readonly store: RunImportStore,
    private readonly notices: RunImportNotices,
    private readonly limits: RunImportLimits,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    private readonly trail: WorkflowTrail | null,
  ) {}

  /**
   * What importing [upload] would do — one entry per package (S-80…S-84).
   *
   * @throws a refusal of the file, or of its one package (D-25)
   */
  async preview(
    upload: RunImportUpload,
    userId: string,
  ): Promise<readonly WorkflowRunImportPackage[]> {
    const outcomes = await this.outcomes(upload, userId);
    return outcomes.map((outcome) =>
      'error' in outcome
        ? { fileName: outcome.fileName, run: null, refused: refusalOf(outcome.error) }
        : { fileName: outcome.fileName, run: this.previewOf(outcome.prepared), refused: null },
    );
  }

  /**
   * [upload] written: each package in its own transaction; one refused does not undo the others
   * (S-95). A file of one package that is refused throws its refusal (D-25).
   */
  async confirm(upload: RunImportUpload, userId: string): Promise<readonly RunImportResult[]> {
    const outcomes = await this.outcomes(upload, userId);
    const results: RunImportResult[] = [];
    for (const outcome of outcomes) {
      results.push(await this.written(outcome, userId, upload, outcomes.length === 1));
    }
    return results;
  }

  /** How large an upload may be — read up to it, and one byte past to refuse it (B-12). */
  get uploadLimit(): number {
    return this.limits.uploadBytes;
  }

  /** The refused imports of the last while, newest first — what the diagnostic lists (B-18). */
  recentRefusals(): readonly RefusedRunImport[] {
    return [...this.refusals].reverse();
  }

  /** Every package of [upload], each checked — a refusal of the whole file thrown and kept. */
  private async outcomes(upload: RunImportUpload, userId: string): Promise<Outcome[]> {
    try {
      const archive = await this.reader.read(upload.fileName, upload.bytes, this.limits);
      const packages = archive.kind === 'one' ? [archive.package] : archive.packages;
      const outcomes: Outcome[] = [];
      for (const read of packages) {
        outcomes.push(await this.outcomeOf(read, userId));
      }
      const single = archive.kind === 'one' ? outcomes[0] : undefined;
      if (single !== undefined && 'error' in single) {
        throw single.error;
      }
      return outcomes;
    } catch (error) {
      this.refused(userId, error, upload.bytes.byteLength);
      throw error;
    }
  }

  private async outcomeOf(read: ReadPackage, userId: string): Promise<Outcome> {
    if ('refused' in read) {
      return { fileName: read.fileName, error: read.refused };
    }
    try {
      return {
        fileName: read.fileName,
        prepared: await this.prepared(read.fileName, read.files, userId),
      };
    } catch (error) {
      if (isRefusal(error)) {
        return { fileName: read.fileName, error };
      }
      throw error;
    }
  }

  private async written(
    outcome: Outcome,
    userId: string,
    upload: RunImportUpload,
    single: boolean,
  ): Promise<RunImportResult> {
    try {
      if ('error' in outcome) {
        throw outcome.error;
      }
      return {
        fileName: outcome.fileName,
        created: await this.saved(outcome.prepared, userId),
        refused: null,
      };
    } catch (error) {
      if (single || !isRefusal(error)) {
        this.refused(userId, error, upload.bytes.byteLength);
        throw error;
      }
      this.refused(userId, error, upload.bytes.byteLength);
      return { fileName: outcome.fileName, created: null, refused: refusalOf(error) };
    }
  }

  /** [prepared] written — or the run that already holds the same package (S-90, S-93). */
  private async saved(prepared: Prepared, userId: string): Promise<{ readonly runId: string }> {
    if (prepared.existing?.relation === 'sameContent') {
      throw new WorkflowRunAlreadyImportedError(prepared.existing.runId);
    }
    const importedAt = this.clock.now();
    const saved = await this.store.save({
      id: this.ids.next(),
      userId,
      fileName: prepared.fileName,
      importedAt,
      contentHash: prepared.hash,
      record: prepared.record,
      version: await this.versionOf(prepared, userId, importedAt),
      logs: prepared.logs,
      decisionIds: prepared.record.decisions.map(() => this.ids.next()),
      remediationIds: prepared.record.remediations.map(() => this.ids.next()),
    });
    if (saved.kind === 'already') {
      throw new WorkflowRunAlreadyImportedError(saved.runId);
    }
    await this.trail?.record({
      userId,
      kind: 'workflow.run.imported',
      subjectId: saved.run.id,
      subjectLabel: prepared.fileName,
      details: {
        originRunId: prepared.record.id,
        steps: prepared.record.steps.length,
        decisions: prepared.record.decisions.length,
        remediations: prepared.record.remediations.length,
        logs: prepared.logs.size,
        bytes: prepared.files.bytes,
      },
      at: importedAt,
    });
    this.notices.imported(userId, saved.run);
    return { runId: saved.run.id };
  }

  /** The version that ran, as this installation would keep it — invalid kept and marked (S-76). */
  private async versionOf(prepared: Prepared, userId: string, at: Date): Promise<NewVersion> {
    const source = prepared.workflow ?? '';
    // Without the version that ran, an empty one, invalid — one per user (D-34).
    const check =
      prepared.workflow === null
        ? { raw: null, valid: false, errors: [], warnings: [] }
        : await this.validator.check(source, userId);
    return versionDraft(this.ids.next(), source, check, {
      origin: 'import',
      fileName: prepared.fileName,
      at,
      userId,
    });
  }

  /** One package read and checked (B-13), with what it relates to here (B-14). */
  private async prepared(fileName: string, files: PackageFiles, userId: string): Promise<Prepared> {
    const record = this.recordOf(files);
    const workflow = files.workflow === null ? null : textOf(files.workflow, 'workflow.yaml');
    const warnings: WorkflowRunImportWarning[] = [];
    const logs = this.logsOf(record, files, warnings);
    await this.workflowWarnings(record, workflow, userId, warnings);
    const hash = recordHashOf(record);
    const existing = existingOf(await this.store.importsOf(userId, record.id), hash);
    return { fileName, record, files, hash, logs, workflow, warnings, existing };
  }

  /**
   * The record of [files], read: `run@1`, or the refusal of a format this installation does not
   * read (S-72, S-73) and of a record past the schema (S-71).
   */
  private recordOf(files: PackageFiles): WorkflowRun {
    const value = yamlOf(textOf(files.run, 'run.yaml'), 'run.yaml');
    const format = (value as { format?: unknown } | null)?.format;
    if (typeof format !== 'string' || !format.startsWith(RUN_FORMAT_PREFIX)) {
      throw new WorkflowRunImportUnsupportedError(typeof format === 'string' ? format : null);
    }
    if (format !== RUN_FORMAT) {
      throw new WorkflowRunImportUnsupportedError(format);
    }
    const issues = this.schema.check(value);
    const fields =
      issues.length > 0
        ? issues.map((issue) => issue.field)
        : coherenceIssues(value as WorkflowRun);
    if (fields.length > 0) {
      throw new WorkflowRunImportRejectedError(
        fields.slice(0, DETAILS_LIMIT).map((field) => ({ rule: 'schema' as RunImportRule, field })),
      );
    }
    return value as WorkflowRun;
  }

  /** The logs that are kept: those the record names, cut at this installation's ceiling (S-78, S-79). */
  private logsOf(
    record: WorkflowRun,
    files: PackageFiles,
    warnings: WorkflowRunImportWarning[],
  ): ReadonlyMap<string, ImportedLog> {
    const referenced = referencedLogs(record);
    const kept = new Map<string, ImportedLog>();
    for (const [name, bytes] of files.logs) {
      if (!referenced.has(name)) {
        warnings.push({ code: 'logUnreferenced', params: { log: name } });
        continue;
      }
      const cut = truncateLog(bytes, this.limits.logBytes);
      if (cut.truncated) {
        warnings.push({ code: 'logTruncated', params: { log: name, size: bytes.byteLength } });
      }
      kept.set(name, { bytes: cut.bytes, size: bytes.byteLength, truncated: cut.truncated });
    }
    for (const name of referenced) {
      if (!files.logs.has(name)) {
        warnings.push({ code: 'logMissing', params: { log: name } });
      }
    }
    return kept;
  }

  /** The version that came: invalid here is a warning (S-76); a step it does not have, too (S-77). */
  private async workflowWarnings(
    record: WorkflowRun,
    workflow: string | null,
    userId: string,
    warnings: WorkflowRunImportWarning[],
  ): Promise<void> {
    if (workflow === null) {
      warnings.push({ code: 'workflowMissing', params: {} });
      return;
    }
    const check = await this.validator.check(workflow, userId);
    if (!check.valid) {
      warnings.push({ code: 'workflowInvalid', params: { errors: check.errors.length } });
    }
    const steps = stepsOf(workflow);
    const unknown = [...new Set(record.steps.map((step) => step.step))].filter(
      (step) => steps !== null && !steps.has(step),
    );
    for (const step of unknown) {
      warnings.push({ code: 'stepUnknown', params: { step } });
    }
  }

  private previewOf(prepared: Prepared): NonNullable<WorkflowRunImportPackage['run']> {
    const { record } = prepared;
    return {
      originRunId: record.id,
      workflow: {
        hash: record.workflow.hash,
        name: record.workflow.name,
        version: record.workflow.version,
      },
      status: record.status,
      startedAt: record.startedAt,
      finishedAt: record.finishedAt,
      counts: { ...record.counts },
      logs: prepared.logs.size,
      cost: { ...record.cost },
      bytes: prepared.files.bytes,
      warnings: [...prepared.warnings],
      existing: prepared.existing === null ? null : { ...prepared.existing },
    };
  }

  /** A refusal kept for the diagnostic: when, the code, the size — never a content (S-108). */
  private refused(userId: string, error: unknown, bytes: number): void {
    const code = (error as { code?: unknown } | null)?.code;
    if (typeof code !== 'string' || code === 'INTERNAL_ERROR') {
      return;
    }
    this.refusals.push({ userId, code, bytes, at: this.clock.now() });
    this.refusals.splice(0, Math.max(0, this.refusals.length - RECENT_REFUSALS));
  }
}
