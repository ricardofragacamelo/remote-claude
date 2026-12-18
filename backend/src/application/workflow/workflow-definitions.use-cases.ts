import type { Clock, IdGenerator } from '@domain/shared';
import {
  contentHashOf,
  inputsOf,
  lineDiff,
  WORKFLOW_FORMAT,
  WorkflowActivationStaleError,
  WorkflowChangedError,
  WorkflowImportUnsupportedError,
  WorkflowInvalidError,
  WorkflowNotFoundError,
} from '@domain/workflow';
import type { WorkflowImportRefusal } from '@domain/workflow';
import type {
  NewVersion,
  StoredVersion,
  StoredWorkflow,
  VersionOrigin,
  WorkflowListing,
  WorkflowRepository,
} from './ports/workflow.repository';
import type { WorkflowCheckResult, WorkflowValidator } from './validate-workflow';
import type { HeldTriggers } from './held-triggers';
import type { WorkflowActivations, WorkflowChanges } from './ports/workflow-activations.port';
import type { WorkflowTrail, WorkflowTrailEntry } from './ports/run-engine.port';

/** The longest name a list shows of a workflow — the schema's own bound (§6.3). */
const NAME_MAX = 120;

/** What a text that is no workflow at all is refused with (D-04): a version must at least be one. */
const REFUSALS: Readonly<Record<WorkflowCheckResult['format'], WorkflowImportRefusal | null>> = {
  current: null,
  unreadable: 'notYaml',
  notWorkflow: 'notWorkflow',
  futureFormat: 'futureFormat',
  unknownFormat: 'unknownFormat',
  missing: 'unknownFormat',
};

/** The list of a person's workflows, and their global switch. */
export interface WorkflowList {
  readonly items: readonly WorkflowListing[];
  readonly paused: boolean;
  readonly held: number;
}

/** A text checked and ready to become a version. */
interface Prepared {
  readonly name: string;
  readonly version: NewVersion;
}

/** The runs of a user, as the global switch pauses and lets go of them (plan 32, B-29). */
export interface RunSwitchboard {
  pauseAll(userId: string): Promise<number>;
  resumeAll(userId: string): Promise<number>;
}

/**
 * The definitions of the workflows (plan 32, B-14): create, save, read, list, restore, validate,
 * activate, deactivate, delete, and the global switch.
 *
 * A version is saved whether it is valid or not — invalid is marked, and never activates (D-10).
 * What is not a workflow text at all is refused: a version must have the format and a name.
 * Every version is born inactive; activating is another gesture, and checks again, against this
 * installation as it is now, that the version still is valid (S-238).
 */
export class WorkflowDefinitions {
  constructor(
    private readonly workflows: WorkflowRepository,
    private readonly validator: WorkflowValidator,
    private readonly ids: IdGenerator,
    private readonly clock: Clock,
    // What hears of a workflow turned on, off or deleted — the triggers and the watched folders
    // (B-17, B-48); `null` in a caller that wires none.
    private readonly activations: WorkflowActivations | null = null,
    // The queue of the global switch, drained when it is lifted (D-18).
    private readonly held: HeldTriggers | null = null,
    // The account trail: an activation and a deactivation are facts of it (B-24, S-118).
    private readonly trail: WorkflowTrail | null = null,
    // The runs the switch pauses and lets go on (B-29, S-153).
    private readonly runs: RunSwitchboard | null = null,
    // Where a change of a workflow is said, for the screens watching every run (B-30).
    private readonly changes: WorkflowChanges | null = null,
  ) {}

  /** A new workflow, its version 1 inactive (B-14). */
  async create(
    userId: string,
    text: string,
    origin: VersionOrigin = 'editor',
    fileName: string | null = null,
  ): Promise<StoredWorkflow> {
    const prepared = await this.prepare(userId, text, origin, fileName);
    const created = await this.workflows.create(
      { id: this.ids.next(), userId, name: prepared.name },
      prepared.version,
    );
    this.changes?.changed(userId, created.id, 'saved', created.latest.number);
    return created;
  }

  /**
   * [text] as the next version — or the same one when it is the latest's text already (S-48).
   *
   * @param expected the number the client read (`If-Match`); `null` when the caller does not race,
   *   as a restore
   * @throws {WorkflowChangedError} another version was saved after [expected] (S-49)
   */
  async save(
    workflowId: string,
    userId: string,
    text: string,
    expected: number | null,
    origin: VersionOrigin = 'editor',
    fileName: string | null = null,
  ): Promise<{ readonly workflow: StoredWorkflow; readonly created: boolean }> {
    await this.read(workflowId, userId);
    const prepared = await this.prepare(userId, text, origin, fileName);
    const outcome = await this.workflows.saveVersion(
      workflowId,
      expected,
      prepared.name,
      prepared.version,
    );

    if (outcome.kind === 'stale') {
      throw new WorkflowChangedError(
        workflowId,
        outcome.current.number,
        lineDiff(outcome.current.source, text),
      );
    }
    if (outcome.kind === 'created') {
      this.changes?.changed(userId, workflowId, 'saved', outcome.workflow.latest.number);
    }
    return { workflow: outcome.workflow, created: outcome.kind === 'created' };
  }

  /** @throws {WorkflowNotFoundError} none of the user's, or deleted — the same answer (S-59) */
  async read(workflowId: string, userId: string): Promise<StoredWorkflow> {
    const workflow = await this.workflows.find(workflowId, userId);
    if (workflow === null) {
      throw new WorkflowNotFoundError(workflowId);
    }
    return workflow;
  }

  async list(userId: string): Promise<WorkflowList> {
    const [items, paused, held] = await Promise.all([
      this.workflows.list(userId),
      this.workflows.paused(userId),
      this.workflows.heldCount(userId),
    ]);
    return { items, paused, held };
  }

  async versions(
    workflowId: string,
    userId: string,
  ): Promise<{
    readonly versions: readonly StoredVersion[];
    readonly active: number | null;
    /** How many runs used each version, by its number (plan 36, S-91). */
    readonly runs: ReadonlyMap<number, number>;
  }> {
    const workflow = await this.read(workflowId, userId);
    const [versions, runs] = await Promise.all([
      this.workflows.versions(workflowId),
      this.workflows.runsByVersion(workflowId),
    ]);
    return { versions, active: workflow.active?.version ?? null, runs };
  }

  /** @throws {WorkflowNotFoundError} the workflow, or that version of it, does not exist */
  async version(workflowId: string, userId: string, number: number): Promise<StoredVersion> {
    await this.read(workflowId, userId);
    const version = await this.workflows.version(workflowId, number);
    if (version === null) {
      throw new WorkflowNotFoundError(workflowId);
    }
    return version;
  }

  /** Version [number] again, as the next one — never an edit of the past (§18). */
  async restore(
    workflowId: string,
    userId: string,
    number: number,
  ): Promise<{ readonly workflow: StoredWorkflow; readonly created: boolean }> {
    const version = await this.version(workflowId, userId, number);
    return this.save(workflowId, userId, version.source, null, 'restore');
  }

  /** What the validation finds in [text], with nothing saved (S-66). */
  validate(userId: string, text: string): Promise<WorkflowCheckResult> {
    return this.validator.check(text, userId);
  }

  /**
   * Turns on version [number] of the workflow, the one whose text [contentHash] names — what the
   * person reviewed (S-60, S-61). Valid against this installation now, or refused (S-62, S-238).
   * The same version already active is no change.
   */
  async activate(
    workflowId: string,
    userId: string,
    number: number,
    contentHash: string,
    locale: string | null = null,
  ): Promise<StoredWorkflow> {
    const workflow = await this.read(workflowId, userId);
    const version = await this.version(workflowId, userId, number);
    if (version.contentHash !== contentHash) {
      throw new WorkflowActivationStaleError(workflowId, number);
    }
    if (workflow.active?.version === number) {
      return workflow;
    }

    const check = await this.validator.check(version.source, userId);
    if (!check.valid || check.definition === null) {
      throw new WorkflowInvalidError(workflowId, number, check.errors.length);
    }
    this.activations?.admit(workflowId, check.definition.trigger);

    await this.workflows.activate(workflowId, {
      id: this.ids.next(),
      version: number,
      contentHash,
      activatedAt: this.clock.now(),
      activatedBy: userId,
      locale,
    });
    await this.activations?.changed(workflowId);
    await this.record(workflow, 'workflow.activated', { version: number });
    this.changes?.changed(userId, workflowId, 'activated', number);
    return this.read(workflowId, userId);
  }

  /** Turns the workflow off; twice is once, with nothing written the second time (S-64). */
  async deactivate(workflowId: string, userId: string): Promise<StoredWorkflow> {
    const workflow = await this.read(workflowId, userId);
    const changed = await this.workflows.deactivate(
      workflowId,
      this.clock.now(),
      userId,
      'deactivated',
    );
    await this.forget(workflowId);
    if (changed) {
      await this.record(workflow, 'workflow.deactivated', {
        version: workflow.active?.version ?? null,
      });
      this.changes?.changed(userId, workflowId, 'deactivated', workflow.active?.version ?? null);
    }
    return this.read(workflowId, userId);
  }

  private async record(
    workflow: StoredWorkflow,
    kind: WorkflowTrailEntry['kind'],
    details: WorkflowTrailEntry['details'],
  ): Promise<void> {
    await this.trail?.record({
      userId: workflow.userId,
      kind,
      subjectId: workflow.id,
      subjectLabel: workflow.name,
      details,
      at: this.clock.now(),
    });
  }

  /** Deactivates, then deletes — only hidden while a run uses one of its versions (S-52). */
  async remove(workflowId: string, userId: string): Promise<void> {
    await this.read(workflowId, userId);
    const now = this.clock.now();
    await this.workflows.deactivate(workflowId, now, userId, 'deleted');
    await this.forget(workflowId);
    await this.workflows.remove(workflowId, now);
    this.changes?.changed(userId, workflowId, 'deleted', null);
  }

  /** A workflow turned off: its held triggers go, and the triggers and folders hear of it (S-259). */
  private async forget(workflowId: string): Promise<void> {
    await this.workflows.dropHeldOf(workflowId);
    await this.activations?.changed(workflowId);
  }

  /**
   * The global switch (D-15); repeating it changes nothing (S-65). On, every run of the user pauses at
   * its safe point (S-153); off, what it paused goes on, and the held triggers are admitted.
   */
  async setPaused(
    userId: string,
    paused: boolean,
  ): Promise<{ readonly paused: boolean; readonly held: number }> {
    await this.workflows.setPaused(userId, paused, this.clock.now());
    if (paused) {
      await this.runs?.pauseAll(userId);
    } else {
      await this.runs?.resumeAll(userId);
      await this.held?.drain(userId);
    }
    this.changes?.changed(userId, null, paused ? 'paused' : 'resumed', null);
    return { paused, held: await this.workflows.heldCount(userId) };
  }

  private async prepare(
    userId: string,
    text: string,
    origin: VersionOrigin,
    fileName: string | null,
  ): Promise<Prepared> {
    const check = await this.validator.check(text, userId);
    const name = nameOrRefusal(check, fileName);

    return {
      name,
      version: versionDraft(this.ids.next(), text, check, {
        origin,
        fileName,
        at: this.clock.now(),
        userId,
      }),
    };
  }
}

/**
 * A version of [text] about to be written, as [check] read it: its hash, its structure, valid or
 * marked — a workflow's (plan 32), or the loose one an imported run ran (plan 33).
 */
export function versionDraft(
  id: string,
  text: string,
  check: Pick<WorkflowCheckResult, 'raw' | 'valid' | 'errors' | 'warnings'>,
  written: {
    readonly origin: VersionOrigin;
    readonly fileName: string | null;
    readonly at: Date;
    readonly userId: string;
  },
): NewVersion {
  return {
    id,
    source: text,
    contentHash: contentHashOf(text),
    format: WORKFLOW_FORMAT,
    parsed: check.raw,
    valid: check.valid,
    errors: check.errors,
    warnings: check.warnings,
    origin: written.origin,
    importedFileName: written.fileName,
    createdAt: written.at,
    createdBy: written.userId,
  };
}

/**
 * The name of the workflow [check] read — or the refusal of a text that is not one we read at all
 * (D-04): not YAML, another format, no name.
 *
 * @throws {WorkflowImportUnsupportedError}
 */
export function nameOrRefusal(check: WorkflowCheckResult, fileName: string | null): string {
  const refusal = REFUSALS[check.format];
  const name = check.raw?.['name'];
  if (refusal !== null) {
    throw new WorkflowImportUnsupportedError(refusal, fileName);
  }
  if (typeof name !== 'string' || name.trim() === '') {
    throw new WorkflowImportUnsupportedError('notWorkflow', fileName);
  }
  return name.trim().slice(0, NAME_MAX);
}

/** What the form of a manual run and the panel draw of a valid version (S-58): trigger, inputs, steps. */
export interface WorkflowOutline {
  readonly trigger: string;
  readonly inputs: readonly {
    readonly name: string;
    readonly type: string;
    readonly label: string;
    readonly defaultValue: string | null;
    readonly options: readonly string[];
    readonly mandatory: boolean;
    readonly example: string | null;
  }[];
  readonly steps: readonly { readonly name: string; readonly action: string }[];
}

type Raw = Readonly<Record<string, unknown>>;

function defaultText(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** The outline of a version that passed the validation — `null` for one that did not. */
export function outlineOf(
  version: Pick<StoredVersion, 'valid' | 'parsed'>,
): WorkflowOutline | null {
  const raw = version.parsed;
  if (!version.valid || raw === null) {
    return null;
  }
  const inputs = inputsOf(raw['inputs']).map((input) => ({
    name: input.name,
    type: input.type,
    label: input.label,
    defaultValue: defaultText(input.defaultValue),
    options: input.options,
    mandatory: input.required,
    example: input.example,
  }));
  return {
    trigger: String((raw['trigger'] as Raw)['on']),
    inputs,
    steps: Object.entries(raw['steps'] as Raw).map(([name, step]) => ({
      name,
      action: String((step as Raw)['action']),
    })),
  };
}
