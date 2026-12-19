import type { Clock } from '@domain/shared';
import {
  contentHashOf,
  WorkflowImportMediaTypeError,
  WorkflowImportTooLargeError,
  WorkflowImportUnsupportedError,
} from '@domain/workflow';
import type { WorkflowImportLimits } from '@domain/workflow';
import type { WorkflowTrail } from './ports/run-engine.port';
import type {
  WorkflowArchives,
  WorkflowFiles,
  WorkflowFileWritten,
} from './ports/workflow-files.port';
import type {
  StoredVersion,
  StoredWorkflow,
  WorkflowRepository,
} from './ports/workflow.repository';
import type { TestCaseBlock } from './ports/test-case-block.port';
import type { TestCaseFields } from './ports/workflow-test-cases.port';
import type { WorkflowTestCases } from './workflow-test-cases';
import type { WorkflowCheckResult, WorkflowValidator } from './validate-workflow';
import { safeFileBase } from './run-header';
import { nameOrRefusal } from './workflow-definitions.use-cases';
import type { WorkflowDefinitions } from './workflow-definitions.use-cases';

/** Where the files of an import come from (B-33): pasted, uploaded, or a file of an allowed folder. */
export type ImportSource =
  | { readonly kind: 'text'; readonly yaml: string; readonly fileName: string | null }
  | {
      readonly kind: 'upload';
      readonly fileName: string;
      readonly bytes: Uint8Array;
    }
  | { readonly kind: 'folder'; readonly workspace: string; readonly path: string };

/** One file of an import, read and checked, with the test cases its block brought (D-18). */
interface PreparedFile {
  readonly text: string;
  readonly cases: readonly TestCaseFields[];
  readonly preview: ImportPreview;
}

/** One workflow of an import, read. */
interface ImportFile {
  readonly fileName: string;
  readonly text: string;
}

/** What importing one file would do (S-169, S-172). */
export interface ImportPreview {
  readonly fileName: string;
  readonly name: string | null;
  readonly check: WorkflowCheckResult;
  readonly suggested: { readonly workflowId: string; readonly name: string } | null;
  readonly sameAsLatest: boolean;
}

/** What importing one file did (S-170, S-171, S-182). */
export interface ImportOutcome {
  readonly fileName: string;
  readonly workflowId: string;
  readonly version: number;
  readonly created: boolean;
  readonly unchanged: boolean;
  readonly valid: boolean;
}

/** Where each file goes: a workflow of the user, or `new` — the suggestion when absent (D-28). */
export type ImportTargets = Readonly<Record<string, string>>;

/** A workflow, as a file: its name and its text. */
export interface ExportedFile {
  readonly fileName: string;
  readonly text: string;
}

/** A refused import, as the diagnostic lists the recent ones (B-34). */
export interface RefusedImport {
  readonly userId: string;
  readonly from: ImportSource['kind'];
  readonly reason: string;
  readonly at: Date;
}

/** How many refused imports the diagnostic keeps. */
const RECENT_REFUSALS = 20;

const YAML = /\.ya?ml$/i;
const ZIP = /\.zip$/i;

/** A name a file can have, from the name of a workflow — what neither a disk nor a zip trips on. */
export function fileNameOf(name: string): string {
  return `${safeFileBase(name, 'workflow')}.yaml`;
}

/** [names], each one made unique with ` (2)`, ` (3)`… before the extension (S-165). */
function unique(files: readonly ExportedFile[]): ExportedFile[] {
  const seen = new Map<string, number>();
  return files.map((file) => {
    const key = file.fileName.toLowerCase();
    const count = (seen.get(key) ?? 0) + 1;
    seen.set(key, count);
    return count === 1
      ? file
      : { ...file, fileName: file.fileName.replace(/\.yaml$/, ` (${String(count)}).yaml`) };
  });
}

/** [bytes] as UTF-8 text — or the refusal of a file that is not text at all. */
function textOf(bytes: Uint8Array, fileName: string): string {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new WorkflowImportUnsupportedError('notYaml', fileName);
  }
}

/**
 * The exchange of workflows (plan 32, B-32…B-34): a version out as its text — byte for byte —, many
 * as a `.zip`, or into an allowed folder; files in, read under the ceilings of D-30, previewed with
 * the validation of **this** installation, and saved as new versions, **never active** (§15.1). Every
 * export and import is a fact of the trail; a refused import too, and the diagnostic keeps the recent
 * ones.
 */
export class WorkflowExchange {
  private readonly refusals: RefusedImport[] = [];

  constructor(
    private readonly workflows: WorkflowRepository,
    private readonly definitions: WorkflowDefinitions,
    private readonly validator: WorkflowValidator,
    private readonly files: WorkflowFiles,
    private readonly archives: WorkflowArchives,
    private readonly limits: WorkflowImportLimits,
    private readonly clock: Clock,
    private readonly trail: WorkflowTrail | null = null,
    // Plan 42, B-05: the test cases that travel in the file of a workflow (D-18).
    private readonly testCases: WorkflowTestCases | null = null,
    private readonly block: TestCaseBlock | null = null,
  ) {}

  /**
   * One version as its file — the active one by default, or the latest without one (S-163, S-164).
   *
   * @throws {WorkflowNotFoundError} none of the user's
   */
  async exportOne(
    workflowId: string,
    userId: string,
    version: number | null,
  ): Promise<ExportedFile> {
    const file = await this.fileOf(workflowId, userId, version);
    await this.record(userId, 'workflow.exported', workflowId, file.fileName, {
      format: 'yaml',
      count: 1,
    });
    return file;
  }

  /** Many, as a `.zip` of one `.yaml` each, names made unique (S-165). */
  async exportMany(ids: readonly string[], userId: string): Promise<Uint8Array> {
    const files: ExportedFile[] = [];
    for (const id of ids) {
      files.push(await this.fileOf(id, userId, null));
    }
    const bytes = await this.archives.zip(
      unique(files).map((file) => ({ name: file.fileName, text: file.text })),
    );
    await this.record(userId, 'workflow.exported', ids.join(','), 'workflows.zip', {
      format: 'zip',
      count: files.length,
    });
    return bytes;
  }

  /**
   * One version written into an allowed folder — never over a file without its version (D-31,
   * S-166, S-167). The tool does not watch nor read back what it wrote.
   */
  async exportTo(
    workflowId: string,
    userId: string,
    target: {
      readonly workspace: string;
      readonly path: string;
      readonly ifMatch: string | null;
      readonly version: number | null;
    },
  ): Promise<WorkflowFileWritten> {
    const file = await this.fileOf(workflowId, userId, target.version);
    const written = await this.files.write({
      userId,
      workspace: target.workspace,
      path: target.path,
      text: file.text,
      ifMatch: target.ifMatch,
    });
    await this.record(userId, 'workflow.exported', workflowId, file.fileName, {
      format: 'folder',
      count: 1,
      replaced: target.ifMatch !== null,
    });
    return written;
  }

  /** What importing [source] would do, with nothing saved (S-169, S-172, S-181). */
  async preview(source: ImportSource, userId: string): Promise<readonly ImportPreview[]> {
    return (await this.prepared(source, userId)).map((file) => file.preview);
  }

  /** The files of [source], read and checked against this installation — or the import refused. */
  private async prepared(source: ImportSource, userId: string): Promise<readonly PreparedFile[]> {
    const files = await this.refusedOr(source, userId, () => this.read(source, userId));
    const mine = await this.workflows.list(userId);
    const prepared: PreparedFile[] = [];
    for (const read of files) {
      // The cases leave the text before anything reads it: a version never carries them (D-18).
      const taken = this.block?.take(read.text) ?? { text: read.text, cases: [] };
      const file = { ...read, text: taken.text };
      const check = await this.validator.check(file.text, userId);
      const name = await this.refusedOr(source, userId, () =>
        Promise.resolve(nameOrRefusal(check, file.fileName)),
      );
      const suggested = mine.find((workflow) => workflow.name === name) ?? null;
      prepared.push({
        text: file.text,
        cases: taken.cases,
        preview: {
          fileName: file.fileName,
          name,
          check,
          suggested: suggested === null ? null : { workflowId: suggested.id, name: suggested.name },
          sameAsLatest: suggested?.latest.contentHash === contentHashOf(file.text),
        },
      });
    }
    return prepared;
  }

  /**
   * [source] saved: each file a new version of its destination — [targets], or the suggestion —,
   * inactive, invalid and marked when it did not pass; the same text as the latest creates nothing
   * (S-170…S-174, S-182). A file that is not a workflow refuses the whole import before anything is
   * kept.
   */
  async importFiles(
    source: ImportSource,
    userId: string,
    targets: ImportTargets,
  ): Promise<readonly ImportOutcome[]> {
    const outcomes: ImportOutcome[] = [];
    for (const { text, cases, preview } of await this.prepared(source, userId)) {
      const target = targets[preview.fileName] ?? preview.suggested?.workflowId ?? 'new';
      const outcome = await this.saved(userId, preview, text, target);
      await this.testCases?.adopt(outcome.workflowId, userId, cases);
      outcomes.push(outcome);
    }
    await this.record(
      userId,
      'workflow.imported',
      outcomes.map((o) => o.workflowId).join(','),
      sourceLabel(source),
      {
        from: source.kind,
        files: outcomes.length,
        created: outcomes.filter((outcome) => outcome.created).length,
        unchanged: outcomes.filter((outcome) => outcome.unchanged).length,
        invalid: outcomes.filter((outcome) => !outcome.valid).length,
      },
    );
    return outcomes;
  }

  /** The refused imports of the last while, newest first — what the diagnostic lists (B-34). */
  recentRefusals(): readonly RefusedImport[] {
    return [...this.refusals].reverse();
  }

  private async saved(
    userId: string,
    preview: ImportPreview,
    text: string,
    target: string,
  ): Promise<ImportOutcome> {
    if (target === 'new') {
      const created = await this.definitions.create(userId, text, 'import', preview.fileName);
      return outcomeOf(preview.fileName, created, true, false);
    }
    const saved = await this.definitions.save(
      target,
      userId,
      text,
      null,
      'import',
      preview.fileName,
    );
    return outcomeOf(preview.fileName, saved.workflow, false, !saved.created);
  }

  private async fileOf(
    workflowId: string,
    userId: string,
    number: number | null,
  ): Promise<ExportedFile> {
    const workflow = await this.definitions.read(workflowId, userId);
    const version = await this.versionOf(workflow, userId, number);
    const cases = (await this.testCases?.list(workflowId, userId)) ?? [];
    const text = this.block === null ? version.source : this.block.append(version.source, cases);
    return { fileName: fileNameOf(workflow.name), text };
  }

  private versionOf(
    workflow: StoredWorkflow,
    userId: string,
    number: number | null,
  ): Promise<StoredVersion> {
    const wanted = number ?? workflow.active?.version ?? null;
    return wanted === null || wanted === workflow.latest.number
      ? Promise.resolve(workflow.latest)
      : this.definitions.version(workflow.id, userId, wanted);
  }

  /** The workflows of [source], each as text, read under the ceilings (D-30). */
  private async read(source: ImportSource, userId: string): Promise<readonly ImportFile[]> {
    switch (source.kind) {
      case 'text':
        return [this.sized(source.yaml, source.fileName ?? 'workflow.yaml')];
      case 'folder':
        return this.fromFolder(source, userId);
      default:
        return this.fromUpload(source.fileName, source.bytes);
    }
  }

  private async fromFolder(
    source: Extract<ImportSource, { kind: 'folder' }>,
    userId: string,
  ): Promise<readonly ImportFile[]> {
    const fileName = source.path.split('/').pop() ?? source.path;
    if (!YAML.test(fileName)) {
      throw new WorkflowImportMediaTypeError(fileName);
    }
    return [this.sized(await this.files.read(userId, source.workspace, source.path), fileName)];
  }

  private async fromUpload(fileName: string, bytes: Uint8Array): Promise<readonly ImportFile[]> {
    if (YAML.test(fileName)) {
      return [
        this.sized(textOf(this.bounded(bytes, 'file', this.limits.fileBytes), fileName), fileName),
      ];
    }
    if (!ZIP.test(fileName)) {
      throw new WorkflowImportMediaTypeError(fileName);
    }
    const entries = await this.archives.unzip(this.bounded(bytes, 'zip', this.limits.zipBytes), {
      entries: this.limits.entries,
      unzippedBytes: this.limits.unzippedBytes,
    });
    return entries
      .filter((entry) => YAML.test(entry.name))
      .map((entry) => {
        const name = entry.name.split('/').pop() ?? entry.name;
        return this.sized(
          textOf(this.bounded(entry.bytes, 'file', this.limits.fileBytes), name),
          name,
        );
      });
  }

  private bounded(bytes: Uint8Array, ceiling: 'file' | 'zip', limit: number): Uint8Array {
    if (bytes.byteLength > limit) {
      throw new WorkflowImportTooLargeError(ceiling, limit);
    }
    return bytes;
  }

  private sized(text: string, fileName: string): ImportFile {
    this.bounded(new TextEncoder().encode(text), 'file', this.limits.fileBytes);
    return { fileName, text };
  }

  /** [work], with a refusal of the import kept — for the trail and the diagnostic — before it goes. */
  private async refusedOr<T>(
    source: ImportSource,
    userId: string,
    work: () => Promise<T>,
  ): Promise<T> {
    try {
      return await work();
    } catch (error) {
      const reason = reasonOf(error);
      if (reason !== null) {
        await this.refused(userId, source, reason);
      }
      throw error;
    }
  }

  private async refused(userId: string, source: ImportSource, reason: string): Promise<void> {
    this.refusals.push({ userId, from: source.kind, reason, at: this.clock.now() });
    this.refusals.splice(0, Math.max(0, this.refusals.length - RECENT_REFUSALS));
    await this.record(userId, 'workflow.importRefused', 'import', sourceLabel(source), {
      from: source.kind,
      reason,
    });
  }

  private async record(
    userId: string,
    kind: 'workflow.exported' | 'workflow.imported' | 'workflow.importRefused',
    subjectId: string,
    subjectLabel: string,
    details: Readonly<Record<string, string | number | boolean | null>>,
  ): Promise<void> {
    await this.trail?.record({
      userId,
      kind,
      subjectId: subjectId.slice(0, 500),
      subjectLabel,
      details,
      at: this.clock.now(),
    });
  }
}

/** Why an import was refused — the reason of the refusal, or its ceiling; `null` for a fault of ours. */
function reasonOf(error: unknown): string | null {
  if (error instanceof WorkflowImportUnsupportedError) {
    return error.reason;
  }
  if (error instanceof WorkflowImportTooLargeError) {
    return `tooLarge:${error.ceiling}`;
  }
  return error instanceof WorkflowImportMediaTypeError ? 'mediaType' : null;
}

/** What the trail names a source by — the file, or the path; never its content. */
function sourceLabel(source: ImportSource): string {
  switch (source.kind) {
    case 'text':
      return source.fileName ?? 'workflow.yaml';
    case 'folder':
      return source.path;
    default:
      return source.fileName;
  }
}

function outcomeOf(
  fileName: string,
  workflow: StoredWorkflow,
  created: boolean,
  unchanged: boolean,
): ImportOutcome {
  return {
    fileName,
    workflowId: workflow.id,
    version: workflow.latest.number,
    created,
    unchanged,
    valid: workflow.latest.valid,
  };
}
