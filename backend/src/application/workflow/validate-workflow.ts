import {
  buildDefinition,
  checkAvailability,
  formatOf,
  validateSemantics,
  WorkflowYamlInvalidError,
} from '@domain/workflow';
import type {
  FormatVerdict,
  InstallationSnapshot,
  IssuePath,
  WorkflowDefinition,
  WorkflowIssue,
  WorkflowStep,
} from '@domain/workflow';
import type { LineSpan, SourcePosition, SourceReading } from './ports/workflow-source-reader.port';
import type { WorkflowSourceReader } from './ports/workflow-source-reader.port';
import type { WorkflowSchema } from './ports/workflow-schema.port';
import type { WorkflowInstallation } from './ports/workflow-installation.port';
import type { WorkflowWorkspaces } from './ports/workflow-workspaces.port';
import type { WorkflowMail } from './ports/workflow-mail.port';
import { webhooksOf } from './ports/webhook-allowlist.port';
import type { WebhookAllowlistSource } from './ports/webhook-allowlist.port';
import { starterOf } from './action-starters';
import { layoutWarnings } from './layout-block';
import { fixOf, sketchOf } from './workflow-sketch';
import { practiceFixOf, practiceWarnings, unreachableFixOf } from './practice-warnings';
import type { IssueFix } from './workflow-sketch';

/** A problem of a text, where it is: the path as text, and the line and the column when there are. */
export interface LocatedIssue {
  readonly path: string;
  readonly line: number | null;
  readonly column: number | null;
  readonly messageKey: string;
  readonly params: Readonly<Record<string, unknown>>;
  /** The certain correction, when there is one (plan 39, D-18). */
  readonly fix?: IssueFix;
}

/** A text drawn though it does not pass the schema (plan 39, D-08): never saved, only drawn. */
export interface WorkflowSketch {
  readonly definition: WorkflowDefinition;
  readonly raw: Readonly<Record<string, unknown>>;
}

/** What checking a text found (plan 32, B-06, B-09): saved or not is the caller's business (D-10). */
export interface WorkflowCheckResult {
  readonly valid: boolean;
  readonly errors: readonly LocatedIssue[];
  readonly warnings: readonly LocatedIssue[];
  /** How the format read — `unreadable` when it is not YAML at all. */
  readonly format: FormatVerdict | 'unreadable';
  /** The structure the text says, when it parsed. */
  readonly raw: Readonly<Record<string, unknown>> | null;
  /** The definition, when the text passed the schema. */
  readonly definition: WorkflowDefinition | null;
  /** The sketch of a text that reads as ours but not past the schema — what the editor draws. */
  readonly sketch?: WorkflowSketch | null;
  /** The lines each part of the text takes — `null` when it did not read as YAML (plan 36, B-05). */
  readonly span: ((path: IssuePath) => LineSpan | null) | null;
}

/** A text read as a workflow, as far as drawing it needs: past the schema, never against the installation. */
export interface ReadWorkflow {
  readonly definition: WorkflowDefinition;
  readonly raw: Readonly<Record<string, unknown>>;
  readonly span: (path: IssuePath) => LineSpan | null;
  /** Read by its sketch: the text does not pass the schema (plan 39, D-08). */
  readonly sketch?: boolean;
}

/** What a text whose `format` is not ours is told (S-13). */
const FORMAT_REFUSALS = {
  notWorkflow: 'workflow.error.notWorkflow',
  futureFormat: 'workflow.error.futureFormat',
  unknownFormat: 'workflow.error.unknownFormat',
} as const;

/** Writes a path the way a screen shows it: `steps.review.next[0].when`. */
export function pathText(path: IssuePath): string {
  return path
    .map((part, index) =>
      typeof part === 'number' ? `[${String(part)}]` : `${index === 0 ? '' : '.'}${part}`,
    )
    .join('');
}

function startsWith(path: IssuePath, prefix: IssuePath): boolean {
  return prefix.every((part, index) => path[index] === part);
}

/** The literal folders of a workflow: the ones the allowlist can be asked about (S-37). */
function literalFolders(definition: WorkflowDefinition): string[] {
  const folders: string[] = [];
  const add = (value: unknown): void => {
    if (typeof value === 'string' && !value.includes('{{')) {
      folders.push(value);
    }
  };
  const walk = (steps: ReadonlyMap<string, WorkflowStep>): void => {
    for (const step of steps.values()) {
      if (step.action === 'session.start') {
        add(step.fields['workspace']);
      }
      if (step.children !== null) {
        walk(step.children);
      }
    }
  };
  add(definition.trigger.fields['workspace']);
  walk(definition.steps);
  return [...new Set(folders)];
}

/** Whether a step of [steps] — or of a loop inside them — is an [action]. */
function hasAction(steps: ReadonlyMap<string, WorkflowStep>, action: string): boolean {
  return [...steps.values()].some(
    (step) =>
      step.action === action || (step.children !== null && hasAction(step.children, action)),
  );
}

/**
 * Checks the text of a workflow against the format and this installation (plan 32, B-05…B-10), in
 * the order that never reads a text "as it happens to parse": YAML first, then the `format`, then
 * what the format knows and what this installation runs, then the schema, and only a text that
 * passed it is read as a definition and checked against the flow, the engines and the folders.
 */
export class WorkflowValidator {
  constructor(
    private readonly reader: WorkflowSourceReader,
    private readonly schema: WorkflowSchema,
    private readonly installation: WorkflowInstallation,
    private readonly workspaces: WorkflowWorkspaces,
    private readonly mail: WorkflowMail | null = null,
    private readonly webhooks: WebhookAllowlistSource | null = null,
  ) {}

  async check(text: string, userId: string): Promise<WorkflowCheckResult> {
    const reading = this.reader.read(text);

    if (reading.kind === 'unreadable') {
      return this.unreadable(reading);
    }

    const verdict = formatOf(reading.value);
    if (verdict === 'notWorkflow' || verdict === 'futureFormat' || verdict === 'unknownFormat') {
      return this.foreign(reading, verdict);
    }

    const raw = reading.value as Readonly<Record<string, unknown>>;
    const availability = checkAvailability(
      raw,
      this.schema.catalogue(),
      this.installation.availability(),
    );
    const schemaIssues = this.schema
      .check(raw)
      .filter((issue) => !availability.unknown.some((path) => startsWith(issue.path, path)));

    if (schemaIssues.length > 0) {
      return {
        ...this.refused(
          verdict,
          raw,
          this.locate(reading, [...availability.issues, ...schemaIssues]),
          reading.span,
        ),
        sketch: this.sketch(raw, schemaIssues),
      };
    }

    const built = this.build(raw);
    const folders = literalFolders(built.definition);
    const allowed = await Promise.all(
      folders.map(
        async (folder) => [folder, await this.workspaces.allowed(folder, userId)] as const,
      ),
    );
    const semantic = validateSemantics(built.definition, {
      engines: this.installation.engines(),
      defaultEngine: this.installation.defaultEngine(),
      ceilings: this.installation.ceilings,
      workspaces: new Map(allowed),
      matcher: this.installation.matcher,
      ...(await this.deliveriesOf(built.definition, userId)),
    });

    const errors = this.locate(reading, [
      ...availability.issues,
      ...built.issues,
      ...semantic.errors,
    ]);
    return {
      valid: errors.length === 0,
      errors,
      warnings: this.locate(reading, [
        ...semantic.warnings,
        ...layoutWarnings(raw),
        // Plan 42, B-06: the warnings of good practice, after the semantic ones.
        ...practiceWarnings(built.definition),
      ]),
      format: verdict,
      raw,
      definition: built.definition,
      span: reading.span,
    };
  }

  /**
   * What the steps that deliver need to know of [userId] (plan 37): the mail, and the entries of the
   * `webhooks:` section they may use — each asked only of a workflow that has the action, and read
   * each time: the allowlist may have been reloaded since the last check (S-62).
   */
  private async deliveriesOf(
    definition: WorkflowDefinition,
    userId: string,
  ): Promise<Pick<InstallationSnapshot, 'mail' | 'webhooks'>> {
    const mail = await this.mailOf(definition, userId);
    const webhooks =
      this.webhooks === null || !hasAction(definition.steps, 'webhook.call')
        ? null
        : webhooksOf(this.webhooks, userId);
    return { ...(mail === null ? {} : { mail }), ...(webhooks === null ? {} : { webhooks }) };
  }

  /**
   * The mail of the installation and of [userId] (plan 37, B-06) — asked only of a workflow that
   * mails, and read each time: the address may have changed since the last check (S-22, S-23).
   */
  private async mailOf(
    definition: WorkflowDefinition,
    userId: string,
  ): Promise<{ configured: boolean; address: string | null } | null> {
    if (this.mail === null || !hasAction(definition.steps, 'email.send')) {
      return null;
    }
    return { configured: this.mail.configured(), address: await this.mail.address(userId) };
  }

  /**
   * [text] read as far as drawing it needs (plan 36, B-05): YAML, our format, the schema, the
   * definition — never the installation, which a stored version is checked against when saved. A
   * text that does not pass the schema is read by its sketch (plan 39, D-08); `null` when it does
   * not read that far (D-20).
   */
  /**
   * [text] read as [read] does, or refused (plan 42, B-04): a text that is no YAML — with where it
   * broke — or not a workflow of the current format, or whose sketch fails too.
   *
   * @throws {WorkflowYamlInvalidError}
   */
  readOrRefuse(text: string): ReadWorkflow {
    const reading = this.reader.read(text);
    if (reading.kind === 'unreadable') {
      throw new WorkflowYamlInvalidError(
        reading.position?.line ?? null,
        reading.position?.column ?? null,
      );
    }
    const read = this.read(text);
    if (read === null) {
      throw new WorkflowYamlInvalidError(null, null);
    }
    return read;
  }

  read(text: string): ReadWorkflow | null {
    const reading = this.reader.read(text);
    if (reading.kind === 'unreadable' || formatOf(reading.value) !== 'current') {
      return null;
    }
    const raw = reading.value as Readonly<Record<string, unknown>>;
    const issues = this.schema.check(raw);
    if (issues.length > 0) {
      // A version kept with errors is drawn by its sketch, as the text being edited is (plan 39, D-08).
      const sketch = this.sketch(raw, issues);
      return sketch === null ? null : { ...sketch, span: reading.span, sketch: true };
    }
    const built = this.build(raw);
    return { definition: built.definition, raw, span: reading.span };
  }

  /**
   * The sketch of [raw] (plan 39, B-05): each broken step born again from its action's starter, the
   * top given its defaults — `null` when even that does not pass the schema (S-18).
   */
  private sketch(
    raw: Readonly<Record<string, unknown>>,
    issues: readonly WorkflowIssue[],
  ): WorkflowSketch | null {
    const drawn = sketchOf(raw, issues, (action) => {
      const starter = starterOf(action);
      const reading = starter === null ? null : this.reader.read(starter);
      return reading?.kind === 'read' && typeof reading.value === 'object' && reading.value !== null
        ? (reading.value as Record<string, unknown>)
        : null;
    });
    if (drawn === null || this.schema.check(drawn).length > 0) {
      return null;
    }
    const built = this.build(drawn);
    return { definition: built.definition, raw: drawn };
  }

  /** [raw] read as a definition, with the home and the ceilings of this installation. */
  private build(raw: Readonly<Record<string, unknown>>): ReturnType<typeof buildDefinition> {
    return buildDefinition(raw, {
      home: this.installation.home,
      ceilings: this.installation.ceilings,
    });
  }

  /** A text that is not YAML at all (S-12). */
  private unreadable(reading: Extract<SourceReading, { kind: 'unreadable' }>): WorkflowCheckResult {
    return this.refused('unreadable', null, [
      {
        path: '',
        line: reading.position?.line ?? null,
        column: reading.position?.column ?? null,
        messageKey: 'workflow.error.notYaml',
        params: { reason: reading.reason },
      },
    ]);
  }

  /** A text whose `format` is not ours — never read as it happens to parse (S-13). */
  private foreign(
    reading: Extract<SourceReading, { kind: 'read' }>,
    verdict: keyof typeof FORMAT_REFUSALS,
  ): WorkflowCheckResult {
    const map = verdict === 'notWorkflow';
    return this.refused(verdict, null, [
      this.located(reading, {
        path: map ? [] : ['format'],
        messageKey: FORMAT_REFUSALS[verdict],
        params: { format: map ? null : (reading.value as Record<string, unknown>)['format'] },
      }),
    ]);
  }

  private refused(
    format: WorkflowCheckResult['format'],
    raw: Readonly<Record<string, unknown>> | null,
    errors: readonly LocatedIssue[],
    span: WorkflowCheckResult['span'] = null,
  ): WorkflowCheckResult {
    return { valid: false, errors, warnings: [], format, raw, definition: null, span };
  }

  /** Every issue at its place, in the order of the text (S-17). */
  private locate(
    reading: Extract<SourceReading, { kind: 'read' }>,
    issues: readonly WorkflowIssue[],
  ): LocatedIssue[] {
    const seen = new Set<string>();
    return issues
      .map((issue) => this.located(reading, issue))
      .filter((issue) => {
        const key = `${issue.path}|${issue.messageKey}|${JSON.stringify(issue.params)}`;
        return seen.has(key) ? false : (seen.add(key), true);
      })
      .sort(
        (a, b) =>
          (a.line ?? Number.MAX_SAFE_INTEGER) - (b.line ?? Number.MAX_SAFE_INTEGER) ||
          (a.column ?? 0) - (b.column ?? 0),
      );
  }

  private located(
    reading: Extract<SourceReading, { kind: 'read' }>,
    issue: WorkflowIssue,
  ): LocatedIssue {
    const position: SourcePosition | null = reading.locate(issue.path);
    const raw =
      typeof reading.value === 'object' && reading.value !== null
        ? (reading.value as Record<string, unknown>)
        : null;
    const fix = fixOf(issue, raw) ?? practiceFixOf(issue) ?? unreachableFixOf(issue);
    return {
      path: pathText(issue.path),
      line: position?.line ?? null,
      column: position?.column ?? null,
      messageKey: issue.messageKey,
      params: issue.params,
      ...(fix === null ? {} : { fix }),
    };
  }
}
