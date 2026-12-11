import {
  decides,
  failureSummary,
  interpolate,
  loopOf,
  sameFailure,
  truncateLog,
} from '@domain/workflow';
import type { DecisionDesk } from '../ports/decision-desk.port';
import type { CommandResult } from '../ports/command-runner.port';
import type { CommandRules } from '../ports/command-rules.port';
import type { WorkflowTrail } from '../ports/run-engine.port';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  RunLog,
  WaitFact,
} from '../ports/workflow-action.port';
import type { RunStepRecord } from '../ports/workflow-run.repository';
import type { Clock } from '@domain/shared';
import { itemAt, lastWorkspace } from '../run-items';
import type { RunCommands } from '../run-commands';
import { awaitingDecision, deciderOf, runEndOf, textField, workFolderIn } from './action-fields';

/** What a verification runs with, from the installation. */
export interface VerifySettings {
  /** The ceiling of a log of a run (`RC_WORKFLOW_RUN_LOG_MAX_BYTES`, D-11). */
  readonly logMaxBytes: number;
  /** How long a command runs when its step says no `timeout`. */
  readonly defaultTimeoutMs: number;
}

/** The three answers of the decision that authorises a command (B-11). */
const DURING_RUN = 'duringRun';
const ALWAYS = 'always';
const NO = 'no';

/** The keys of that decision: the backend writes none of its words (D-41, AGENTS rule 2). */
export const AUTHORIZE_KEYS = {
  title: 'workflow.decision.authorizeTitle',
  prompt: 'workflow.decision.authorizePrompt',
  duringRun: 'workflow.decision.authorizeDuringRun',
  always: 'workflow.decision.authorizeAlways',
  no: 'workflow.decision.authorizeNo',
} as const;

/** What a verification carries between its steps: the command, where, and the rule that let it. */
interface Planned {
  readonly command: string;
  readonly workspace: string;
  readonly ruleIds: readonly string[];
  /** The rules were granted for this run only, and go when it ends (S-51). */
  readonly duringRun: boolean;
}

function failed(
  kind: 'permissionDenied' | 'verificationFailed' | 'timeout' | 'noProgress',
  params: Record<string, string | number>,
  extra: { output?: Record<string, unknown>; logs?: readonly RunLog[]; escalate?: boolean } = {},
): ActionOutcome {
  // The log of the verification is the error's evidence (§11.3, S-73).
  const log = typeof extra.output?.['log'] === 'string' ? extra.output['log'] : null;
  return { kind: 'failed', error: { kind, params, log }, ...extra };
}

/**
 * The name of the log of a verification: its batch — or the run — and its visit (S-60); a retry of
 * the same visit, after a restart, has its own (S-64): the log before it is never written over.
 */
export function checkLogName(item: number | null, visit: number, attempt = 1): string {
  const name = `check-${item === null ? 'run' : String(item + 1)}-${String(visit)}`;
  return attempt > 1 ? `${name}-${String(attempt)}` : name;
}

/**
 * `verify` (plan 34, B-11, B-12): the command of the project, run by the engine — **the exit code
 * decides** (S-57), never what it says. It runs only when a rule a person granted lets it (B-11):
 * `deny` fails the step, no rule opens the decision "authorise «command» in this project?", and its
 * answer grants the rule — for the run, or for good — or fails the step. The command runs off the
 * line of the run (`command`); its output is kept as the log `check-<batch>-<visit>`, cut at the
 * ceiling, and summed up for the step that fixes it.
 */
export class VerifyAction implements ActionHandler {
  readonly action = 'verify';

  constructor(
    private readonly commands: RunCommands,
    private readonly rules: CommandRules,
    private readonly desk: DecisionDesk,
    private readonly trail: WorkflowTrail,
    private readonly clock: Clock,
    private readonly settings: VerifySettings,
  ) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    if (nothingToVerify(context)) {
      // The final verification of a run whose batches all failed or were skipped (S-67).
      return { kind: 'succeeded', output: { skipped: true, reason: 'noBatchDone' } };
    }
    const target = targetOf(context);
    if ('cause' in target) {
      return failed('verificationFailed', { cause: target.cause });
    }
    const { command, workspace } = target;
    const verdict = await this.rules.evaluate(
      context.run.userId,
      engineOf(context),
      command,
      workspace,
    );
    if (verdict.outcome === 'deny') {
      // The folder goes with it: the rule a person grants from the refusal is for it (S-87).
      return failed('permissionDenied', { command, folder: workspace });
    }
    if (verdict.outcome === 'ask') {
      return this.ask(context, command, workspace, verdict.uncovered);
    }
    const ruleIds = verdict.ruleId === null ? [] : [verdict.ruleId];
    return this.launch(context, { command, workspace, ruleIds, duringRun: false });
  }

  resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    if (fact.kind === 'command') {
      return this.ended(context, fact.data);
    }
    return this.answered(context, fact);
  }

  /** No rule lets it run: the decision that authorises it (S-50, S-53). */
  private async ask(
    context: ActionContext,
    command: string,
    workspace: string,
    uncovered: readonly string[],
  ): Promise<ActionOutcome> {
    const parts = (uncovered.length === 0 ? [command] : uncovered).join(' · ');
    const option = (id: string, key: string) => ({ id, label: key, labelKey: key });
    const decisionId = await this.desk.open({
      ...deciderOf(context),
      title: AUTHORIZE_KEYS.title,
      titleKey: AUTHORIZE_KEYS.title,
      titleParams: { command: parts },
      context: null,
      questions: [
        {
          id: 'authorize',
          prompt: AUTHORIZE_KEYS.prompt,
          promptKey: AUTHORIZE_KEYS.prompt,
          promptParams: { command: parts, folder: workspace },
          kind: 'single',
          options: [
            option(DURING_RUN, AUTHORIZE_KEYS.duringRun),
            option(ALWAYS, AUTHORIZE_KEYS.always),
            option(NO, AUTHORIZE_KEYS.no),
          ],
        },
      ],
      evidence: [{ kind: 'folder', ref: workspace }],
      blocks: 'run',
      deadline: null,
      onDeadline: null,
    });
    return awaitingDecision(context, decisionId, command);
  }

  /** The answer of the decision: the rule granted, and the command run — or the step refused (S-51, S-52). */
  private async answered(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    const { run } = context;
    // The step asked, so it had a command and a folder: the same ones, read again.
    const { command, workspace } = targetOf(context) as Target;
    const choice = fact.data['status'] === 'answered' ? answerOf(fact) : null;
    if (choice !== DURING_RUN && choice !== ALWAYS) {
      return failed('permissionDenied', { command, folder: workspace });
    }
    const verdict = await this.rules.evaluate(run.userId, engineOf(context), command, workspace);
    const duringRun = choice === DURING_RUN;
    const ruleIds = await this.rules.grant({
      userId: run.userId,
      commands: verdict.uncovered.length === 0 ? [command] : verdict.uncovered,
      folder: workspace,
      expiresAt: duringRun ? runEndOf(run) : null,
    });
    return this.launch(context, { command, workspace, ruleIds, duringRun });
  }

  /** When the run can last no longer — the life of a rule granted for it (D-12). */
  /** The command, started off the line of the run; the step waits for its end. */
  private launch(context: ActionContext, planned: Planned): ActionOutcome {
    const { run, step } = context;
    const token = `${run.id}:${String(context.seq)}:${String(context.attempt)}`;
    this.commands.start(
      run.id,
      token,
      {
        command: planned.command,
        cwd: planned.workspace,
        timeoutMs: step.timeoutMs ?? this.settings.defaultTimeoutMs,
        maxBytes: this.settings.logMaxBytes,
      },
      { planned },
    );
    return {
      kind: 'waiting',
      wait: { kind: 'command', reference: token },
      prompt: planned.command,
    };
  }

  /** What the command did: passed by its exit code, the log kept, the summary, the trail (S-57…S-66). */
  private async ended(
    context: ActionContext,
    data: Readonly<Record<string, unknown>>,
  ): Promise<ActionOutcome> {
    const planned = data['planned'] as Planned;
    const result = data['result'] as CommandResult;
    const { output, logs } = this.recordOf(context, planned, result);
    await this.said(context, planned, result);
    if (result.timedOut) {
      const timeout = context.step.timeoutMs ?? this.settings.defaultTimeoutMs;
      return failed('timeout', { timeout }, { output, logs });
    }
    if (output['passed'] !== true) {
      // The same failure as the verification before it, of the same batch: a third try learns
      // nothing — it escalates, past the step's `onError` (S-70, D-15).
      if (repeated(context, String(output['summary']))) {
        const params = { step: context.step.name, cause: 'sameFailure' };
        return failed('noProgress', params, { output, logs, escalate: true });
      }
      const exitCode = String(result.exitCode ?? '');
      // `supervised` asks the person at once: no fix runs first (S-132, proposal §9.7).
      const supervised = decides(context.definition.autonomy, 'verification') === 'human';
      return failed(
        'verificationFailed',
        { exitCode },
        { output, logs, ...(supervised ? { escalate: true } : {}) },
      );
    }
    return { kind: 'succeeded', output, logs };
  }

  /** The output of the step and its log: passed by the exit code, summed up, cut at the ceiling. */
  private recordOf(
    context: ActionContext,
    planned: Planned,
    result: CommandResult,
  ): { output: Record<string, unknown>; logs: RunLog[] } {
    const { run, definition, step } = context;
    const visit = (run.steps.find((entry) => entry.seq === context.seq) as RunStepRecord).visit;
    const item = loopOf(definition, step.name) === null ? null : itemAt(run, definition, step.name);
    const name = checkLogName(item?.index ?? null, visit, context.attempt);
    const kept = truncateLog(result.output, this.settings.logMaxBytes);
    const verification = {
      passed: result.exitCode === 0 && !result.timedOut && !result.aborted,
      exitCode: result.exitCode,
      summary: failureSummary(new TextDecoder().decode(kept.bytes)),
      command: planned.command,
      log: name,
      truncated: kept.truncated || result.truncated,
      durationMs: result.durationMs,
    };
    return {
      output: {
        ...verification,
        verification,
        rule: { ids: [...planned.ruleIds], duringRun: planned.duringRun },
      },
      logs: [{ name, bytes: kept.bytes, size: result.size, truncated: verification.truncated }],
    };
  }

  /** The verification in the trail (S-66) — a trail that cannot be written fails it, as every write does. */
  private said(context: ActionContext, planned: Planned, result: CommandResult): Promise<void> {
    const { run } = context;
    return this.trail.record({
      userId: run.userId,
      kind: 'workflow.verified',
      subjectId: run.id,
      subjectLabel: run.workflowName,
      details: {
        command: planned.command,
        folder: planned.workspace,
        exitCode: result.exitCode,
        durationMs: result.durationMs,
        ruleId: planned.ruleIds[0] ?? null,
        duringRun: planned.duringRun,
      },
      at: this.clock.now(),
    });
  }
}

/** Whether the verification before this one, of the same step and batch, failed the same way. */
function repeated(context: ActionContext, summary: string): boolean {
  const { run, step } = context;
  const current = run.steps.find((entry) => entry.seq === context.seq) as RunStepRecord;
  const before = run.steps.filter(
    (entry) =>
      entry.step === step.name &&
      entry.seq < current.seq &&
      entry.status === 'failed' &&
      entry.item?.index === current.item?.index,
  );
  const previous = before.at(-1)?.output?.['summary'];
  return typeof previous === 'string' && sameFailure(previous, summary);
}

/** A final verification of a run with batches, none of them done: nothing to verify (S-67). */
function nothingToVerify(context: ActionContext): boolean {
  const { run, definition, step } = context;
  return (
    loopOf(definition, step.name) === null &&
    run.items.length > 0 &&
    !run.items.some((item) => item.status === 'done')
  );
}

/** The command — the step's, or the workflow's — and the folder, or why there is none to run. */
/** The command of a verification and where it runs. */
interface Target {
  readonly command: string;
  readonly workspace: string;
}

function targetOf(context: ActionContext): Target | { readonly cause: string } {
  const { step, definition, run } = context;
  // One of the two is there: the validation refuses a `verify` with neither (S-62).
  const raw =
    typeof step.fields['command'] === 'string' ? step.fields['command'] : definition.verify;
  const command = interpolate(raw as string, context.scope);
  const named = textField(context, 'workspace');
  const workspace = named === null ? lastWorkspace(run) : workFolderIn(run, named);
  if (workspace === null) {
    return { cause: 'noWorkspace' };
  }
  return command.trim() === '' ? { cause: 'noCommand' } : { command, workspace };
}

/** The engine whose rules a command answers to: the workflow's — `null` for the installation's. */
function engineOf(context: ActionContext): string | null {
  return context.definition.engine;
}

/** The option chosen in the decision — the box checked the answer against its one question. */
function answerOf(fact: WaitFact): string | null {
  const [first] = fact.data['answers'] as readonly { readonly selected: readonly string[] }[];
  return first?.selected[0] ?? null;
}
