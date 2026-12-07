import type { Clock } from '@domain/shared';
import { evaluateCondition, interpolate, parseDuration } from '@domain/workflow';
import type { Condition, PatternMatcher } from '@domain/workflow';
import type { WorkflowAdmission } from '../admission';
import type { DecisionDesk } from '../ports/decision-desk.port';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  WaitFact,
} from '../ports/workflow-action.port';
import type { WorkflowRunRepository } from '../ports/workflow-run.repository';
import { NOTIFY_MESSAGE_MAX } from '../ports/workflow-notifier.port';
import type {
  NotifyChannel,
  NotifySeverity,
  WorkflowNotifier,
} from '../ports/workflow-notifier.port';
import type { TriggerIndex } from '../trigger-index';
import { checkedInputs } from '../workflow-runs.use-cases';
import { rawText, recordField, requiredRaw, requiredText, textField } from './action-fields';

/** How often a `wait: { until }` looks at its condition again (S-143). */
export const CONDITION_LOOK_MS = 30_000;

/**
 * `notify` (plan 32, B-28, S-140): the owner's own words, filled from the run and cut at the format's
 * ceiling, to the centre and the phone the step names — the centre alone when it names none. The
 * output says where it arrived; nowhere is `deliveryFailed`.
 */
export class NotifyAction implements ActionHandler {
  readonly action = 'notify';

  constructor(private readonly notifier: WorkflowNotifier) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const message = requiredText(context, 'message').slice(0, NOTIFY_MESSAGE_MAX);
    const fields = context.step.fields;
    const channels = Array.isArray(fields['channels'])
      ? (fields['channels'] as NotifyChannel[])
      : (['center'] as NotifyChannel[]);
    try {
      const delivered = await this.notifier.notify({
        userId: context.run.userId,
        runId: context.run.id,
        seq: context.seq,
        workflowName: context.run.workflowName,
        message,
        severity: (rawText(context.step, 'severity') ?? 'info') as NotifySeverity,
        channels,
      });
      return { kind: 'succeeded', output: { delivered: [...delivered] } };
    } catch {
      return {
        kind: 'failed',
        error: { kind: 'deliveryFailed', params: { channels: channels.join(',') } },
      };
    }
  }
}

/**
 * `decision.request` (plan 32, B-28, D-27): opens a decision in the box of plan 31, linked to the run,
 * and waits for its answer — the `decision.answered` on the bus, once (S-141, S-142). The output is
 * what was answered, by whom, from where.
 */
export class DecisionRequestAction implements ActionHandler {
  readonly action = 'decision.request';

  constructor(
    private readonly desk: DecisionDesk,
    private readonly clock: Clock,
  ) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const { run, step } = context;
    const fields = step.fields;
    const deadline = parseDuration(rawText(step, 'deadline') ?? '');
    const decisionId = await this.desk.open({
      userId: run.userId,
      runId: run.id,
      workflowName: run.workflowName,
      step: step.name,
      seq: context.seq,
      attempt: context.attempt,
      title: requiredRaw(step, 'title'),
      context: textField(context, 'context'),
      // Required, and a list, by the format.
      questions: fields['questions'] as Readonly<Record<string, unknown>>[],
      evidence: Array.isArray(fields['evidence'])
        ? (fields['evidence'] as { kind: string; ref: string }[])
        : [],
      blocks: fields['blocks'] === 'item' ? 'item' : 'run',
      deadline: deadline === null ? null : new Date(this.clock.now().getTime() + deadline),
      onDeadline:
        fields['onDeadline'] === 'stop' ? 'stop' : deadline === null ? null : 'recommended',
    });
    return {
      kind: 'waiting',
      wait: { kind: 'decision', reference: decisionId },
      decision: { decisionId, stepSeq: context.seq, step: step.name, itemIndex: null },
    };
  }

  resume(_context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    if (fact.data['status'] !== 'answered') {
      return Promise.resolve({
        kind: 'failed',
        error: { kind: 'timeout', params: { decision: String(fact.reference) } },
      });
    }
    return Promise.resolve({
      kind: 'succeeded',
      output: {
        answers: fact.data['answers'] ?? [],
        by: fact.data['by'] ?? null,
        from: fact.data['from'] ?? null,
        note: fact.data['note'] ?? null,
      },
    });
  }
}

/**
 * `wait` (plan 32, B-28, S-143): a time — the step looks again at its end —, or a condition over the
 * run, looked at now and every {@link CONDITION_LOOK_MS} until it holds; the step's `timeout` fails
 * it first.
 */
export class WaitAction implements ActionHandler {
  readonly action = 'wait';

  constructor(
    private readonly clock: Clock,
    private readonly matcher: PatternMatcher,
  ) {}

  start(context: ActionContext): Promise<ActionOutcome> {
    const duration = parseDuration(rawText(context.step, 'for') ?? '');
    if (duration !== null) {
      return Promise.resolve({
        kind: 'waiting',
        wait: {
          kind: 'time',
          reference: null,
          wakeAt: new Date(this.clock.now().getTime() + duration),
        },
      });
    }
    return Promise.resolve(this.look(context));
  }

  resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    return Promise.resolve(
      fact.kind === 'time' ? { kind: 'succeeded', output: null } : this.look(context),
    );
  }

  private look(context: ActionContext): ActionOutcome {
    const until = recordField(context.step, 'until') as Condition | null;
    if (until !== null && evaluateCondition(until, context.scope, this.matcher).value) {
      return { kind: 'succeeded', output: null };
    }
    return {
      kind: 'waiting',
      wait: {
        kind: 'condition',
        reference: null,
        wakeAt: new Date(this.clock.now().getTime() + CONDITION_LOOK_MS),
      },
    };
  }
}

/**
 * `workflow.run` (plan 32, B-28, S-144, S-145): another active workflow of the owner, as a
 * sub-routine — admitted one level deeper, with the step's inputs, and waited for; its outputs are
 * the step's. An inactive one is `definitionChanged`; one past `maxDepth` is `limitExceeded`.
 */
export class WorkflowRunAction implements ActionHandler {
  readonly action = 'workflow.run';

  constructor(
    private readonly index: TriggerIndex,
    private readonly admission: WorkflowAdmission,
    private readonly runs: WorkflowRunRepository,
  ) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const { run, step } = context;
    const name = requiredRaw(step, 'workflow');
    const entry = this.index.named(run.userId, name);
    if (entry === null) {
      return { kind: 'failed', error: { kind: 'definitionChanged', params: { workflow: name } } };
    }
    const given = recordField(step, 'inputs') ?? {};
    const inputs = checkedInputs(entry.definition.inputs, filled(given, context));
    const outcome = await this.admission.admit(
      entry,
      {
        on: 'workflow.run',
        eventId: `${run.id}:${String(context.seq)}:${String(context.attempt)}`,
        userId: run.userId,
        depth: run.depth,
        data: { parentRunId: run.id, step: step.name },
        parentRunId: run.id,
        inputs,
      },
      null,
    );
    if (outcome.kind === 'created') {
      return { kind: 'waiting', wait: { kind: 'run', reference: outcome.runId } };
    }
    const limit = outcome.kind === 'discarded' ? outcome.reason : 'held';
    return {
      kind: 'failed',
      error: { kind: 'limitExceeded', params: { limit, workflow: name } },
    };
  }

  async resume(_context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    const child = await this.runs.read(String(fact.reference), null);
    if (child === null || child.status !== 'succeeded') {
      return {
        kind: 'failed',
        error: {
          kind: 'sessionFailed',
          params: { cause: 'childRun', status: child?.status ?? 'gone' },
        },
      };
    }
    const steps: Record<string, unknown> = {};
    for (const entry of child.steps) {
      steps[entry.step] = entry.output;
    }
    return { kind: 'succeeded', output: { runId: child.id, steps } };
  }
}

/** The inputs a step gives its child, each string filled from the run. */
function filled(
  given: Readonly<Record<string, unknown>>,
  context: ActionContext,
): Readonly<Record<string, unknown>> {
  const out: Record<string, unknown> = {};
  for (const [name, value] of Object.entries(given)) {
    out[name] = typeof value === 'string' ? interpolate(value, context.scope) : value;
  }
  return out;
}
