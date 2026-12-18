import {
  buildDefinition,
  loopOf,
  PLAN_32_REMEDIATIONS,
  PLAN_37_REMEDIATIONS,
  stepOf,
  WorkflowInputsInvalidError,
  WorkflowItemNotFoundError,
  WorkflowItemStateConflictError,
  WorkflowStepNotFoundError,
} from '@domain/workflow';
import type {
  RunError,
  WorkflowCeilings,
  WorkflowDefinition,
  WorkflowStep,
} from '@domain/workflow';
import type { CommandRules } from './ports/command-rules.port';
import type { WorkflowRepository } from './ports/workflow.repository';
import type {
  RunItemRecord,
  RunStepRecord,
  RunTransition,
  StoredRun,
} from './ports/workflow-run.repository';
import { itemAt, lastWorkspace, loopEntryOf, movedItem, skippedWithDependents } from './run-items';
import { maxVisitsOf, nextAttemptOf, nextSeq, positionOf, withHold, withVisit } from './run-scope';

/** What a remediation of the chained work names beyond the verb (plan 34, B-16). */
export interface WorkRemediationRequest {
  readonly runId: string;
  readonly userId: string;
  readonly action: string;
  readonly text?: string | null;
  /** `resumeFrom` and `editAndResume`: the step, and the batch, to go on from. */
  readonly step?: string;
  readonly item?: number;
  /** `grantRuleAndRetry`: the rule a person granted — the draft the card filled, edited or not. */
  readonly rule?: { readonly pattern: string; readonly scope: 'project' | 'always' };
  /** `editAndResume`: the version of the same workflow the run goes on in. */
  readonly version?: number;
}

/** What a remediation of the chained work does: a change, and the loop to go on in afterwards. */
export interface WorkChange {
  readonly change: RunTransition;
  /** The loop whose next batch starts once the change is written — a batch was skipped. */
  readonly continueLoop?: WorkflowStep;
}

/** The verbs of this module. The others are plan 32's. */
export const WORK_REMEDIATIONS: readonly string[] = [
  'retryWithGuidance',
  'skipItem',
  'resumeFrom',
  'grantRuleAndRetry',
  'takeOver',
  'editAndResume',
];

/**
 * Every remediation this installation applies: plan 32's, the chained work's (plan 34), and the
 * `ignoreAndContinue` of a delivery (plan 37, D-17).
 */
export const WORKFLOW_REMEDIATIONS: readonly string[] = [
  ...PLAN_32_REMEDIATIONS,
  ...WORK_REMEDIATIONS,
  ...PLAN_37_REMEDIATIONS,
];

/** What the remediations of the chained work need from the installation. */
export interface WorkRemediationTools {
  readonly workflows: WorkflowRepository | null;
  readonly rules: CommandRules | null;
  readonly ceilings: WorkflowCeilings;
  readonly home: string;
}

/** A text a person must write, refused blank (S-83). */
function required(text: string | null | undefined, field: string): string {
  if (text === undefined || text === null || text.trim() === '') {
    throw new WorkflowInputsInvalidError([{ field, rule: 'required' }]);
  }
  return text;
}

/**
 * The remediations that only make sense with batches (plan 34, B-16; proposal §11.3) — each one a
 * transition the use case writes with the error closed and the remediation recorded.
 */
export class WorkRemediations {
  constructor(private readonly tools: WorkRemediationTools) {}

  /** @returns the change of [request.action], or `null` when it is not one of this module's */
  async changeOf(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    error: RunError,
    request: WorkRemediationRequest,
    now: Date,
  ): Promise<WorkChange | null> {
    switch (request.action) {
      case 'retryWithGuidance':
        return {
          change: this.withGuidance(
            run,
            definition,
            entry,
            error,
            required(request.text, 'text'),
            now,
          ),
        };
      case 'skipItem':
        return this.skipped(run, definition, entry, now);
      case 'resumeFrom':
        return {
          change: this.resumed(run, definition, required(request.step, 'step'), request.item, now),
        };
      case 'grantRuleAndRetry':
        return { change: await this.granted(run, entry, error, request, now) };
      case 'takeOver':
        return { change: this.takenOver(run, definition, entry, now) };
      case 'editAndResume':
        return { change: await this.edited(run, request, now) };
      default:
        return null;
    }
  }

  /**
   * A new fix with what the person wrote (S-82): at the step the failure goes to — the `goto` of its
   * `onError`, the fix of a verification —, with one more visit than it had, the text in
   * `remediation.guidance`.
   */
  private withGuidance(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    error: RunError,
    text: string,
    now: Date,
  ): RunTransition {
    const origin =
      stepOf(definition, String(error.params['step'] ?? entry.step)) ??
      stepOf(definition, entry.step);
    const onError = (origin as WorkflowStep).onError;
    const target =
      typeof onError === 'object' && onError.kind === 'step'
        ? (stepOf(definition, onError.step) as WorkflowStep)
        : (origin as WorkflowStep);
    const visits = (run.limits['visits'] ?? {}) as Record<string, number>;
    const item = itemAt(run, definition, target.name);
    // One more fix is one more look at it: the step that failed gets a visit too (D-47).
    const raised = { ...visits, [target.name]: maxVisitsOf(run, target) + 1 };
    if (origin !== undefined && origin.name !== target.name) {
      raised[origin.name] = maxVisitsOf(run, origin) + 1;
    }
    return {
      status: 'running',
      finishedAt: null,
      wait: null,
      limits: { ...run.limits, visits: raised },
      position: positionOf(target.name, nextSeq(run), 1, now, null, item?.index ?? null, text),
    };
  }

  /** The batch is skipped (S-84) — no dependents before F5 — and its loop goes on. */
  private skipped(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    now: Date,
  ): WorkChange {
    const loop = loopOf(definition, entry.step);
    const item = itemAt(run, definition, entry.step);
    if (loop === null || item === null) {
      throw new WorkflowItemNotFoundError(run.id, entry.item?.index ?? -1);
    }
    return {
      change: {
        status: 'running',
        finishedAt: null,
        wait: null,
        items: skippedWithDependents(run, item, now),
      },
      continueLoop: loop,
    };
  }

  /**
   * The run goes on from [step] — and, inside a loop, from batch [index] (S-85): the batches done
   * before it are not run again; the ones after it that had started wait again.
   */
  resumed(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: string,
    index: number | undefined,
    now: Date,
  ): RunTransition {
    const target = stepOf(definition, step);
    if (target === undefined) {
      throw new WorkflowStepNotFoundError(run.id, step);
    }
    const items = this.restartedFrom(run, definition, step, index, now);
    const position = positionOf(step, nextSeq(run), 1, now, null, index ?? null);
    const limits = withVisit(run, target, items[0] ?? null);
    return { status: 'running', finishedAt: null, wait: null, position, items, limits };
  }

  /** The batches a resumption moves: [index] back to work, the later started ones waiting again. */
  private restartedFrom(
    run: StoredRun,
    definition: WorkflowDefinition,
    step: string,
    index: number | undefined,
    now: Date,
  ): readonly RunItemRecord[] {
    const loop = loopOf(definition, step);
    const entry = loop === null ? null : loopEntryOf(run, loop.name);
    if (entry === null || index === undefined) {
      return [];
    }
    const batches = run.items.filter((item) => item.loopSeq === entry.seq);
    const chosen = batches.find((item) => item.index === index);
    if (chosen === undefined) {
      throw new WorkflowItemNotFoundError(run.id, index);
    }
    if (chosen.status === 'done' || chosen.status === 'skipped') {
      throw new WorkflowItemStateConflictError(run.id, index, chosen.status, 'resumeFrom');
    }
    const later = batches.filter(
      (item) => item.index > index && item.startedAt !== null && item.status !== 'done',
    );
    // Moved by hand, past the table of moves: a resumption is a person rewinding the loop.
    return [
      { ...chosen, status: 'running', startedAt: chosen.startedAt ?? now, finishedAt: null },
      ...later.map((item) => ({
        ...item,
        status: 'pending' as const,
        startedAt: null,
        finishedAt: null,
      })),
    ];
  }

  /** The rule a person granted from the refusal, then the step again (S-87). */
  private async granted(
    run: StoredRun,
    entry: RunStepRecord,
    error: RunError,
    request: WorkRemediationRequest,
    now: Date,
  ): Promise<RunTransition> {
    const rule = request.rule;
    if (rule === undefined || this.tools.rules === null) {
      throw new WorkflowInputsInvalidError([{ field: 'rule', rule: 'required' }]);
    }
    await this.tools.rules.grantRule({
      userId: run.userId,
      pattern: rule.pattern,
      scope: rule.scope,
      // The folder of the refusal — a verification's —, or the last session's (a tool refused).
      folder:
        typeof error.params['folder'] === 'string' ? error.params['folder'] : lastWorkspace(run),
    });
    return {
      status: 'running',
      finishedAt: null,
      wait: null,
      position: nextAttemptOf(run, entry, now),
    };
  }

  /**
   * A person takes the batch over (S-88, D-17): the run waits, paused, with the batch blocked; the
   * person works in the conversation of the batch, and hands it back with `handback`.
   */
  private takenOver(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
    now: Date,
  ): RunTransition {
    const item = itemAt(run, definition, entry.step);
    const position = withHold(run.position, { kind: 'pause', by: 'person' });
    return {
      status: 'paused',
      finishedAt: null,
      wait: null,
      position: { ...position, takenOver: { seq: entry.seq, at: now.toISOString() } },
      items: item === null ? [] : [movedItem(item, 'blocked', now)],
    };
  }

  /**
   * The run goes on in a newer version of its workflow (S-90, D-16): exported, edited, imported as
   * that version; from the step chosen, which the new version must have.
   */
  private async edited(
    run: StoredRun,
    request: WorkRemediationRequest,
    now: Date,
  ): Promise<RunTransition> {
    const workflows = this.tools.workflows;
    const number = request.version;
    const version =
      workflows === null || number === undefined || run.workflowId === null
        ? null
        : await workflows.version(run.workflowId, number);
    if (
      version === null ||
      version.parsed === null ||
      !version.valid ||
      version.number <= run.version
    ) {
      throw new WorkflowInputsInvalidError([{ field: 'version', rule: 'newerValid' }]);
    }
    const { definition } = buildDefinition(version.parsed, {
      home: this.tools.home,
      ceilings: this.tools.ceilings,
    });
    const step = required(request.step, 'step');
    return {
      ...this.resumed(run, definition, step, request.item, now),
      versionId: version.id,
      version: version.number,
    };
  }
}
