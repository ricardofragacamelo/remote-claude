import { jsonSchemaOf, outputMismatch, runErrorOf } from '@domain/workflow';
import type { RunDiagnosis, RunError } from '@domain/workflow';
import type {
  ActionContext,
  ActionHandler,
  ActionOutcome,
  WaitFact,
} from '../ports/workflow-action.port';
import type { WorkflowSessions } from '../ports/workflow-sessions.port';
import type { RunStepRecord } from '../ports/workflow-run.repository';
import { itemAt, lastWorkspace } from '../run-items';
import { entrySession, rawText } from './action-fields';
import { openerOf } from './session-actions';

/** What a diagnosis answers, in the short dialect of structured output (plan 34, B-15). */
export const DIAGNOSIS_DIALECT: Readonly<Record<string, unknown>> = {
  probableCause: { type: 'text', description: 'The most likely cause of the failure.' },
  evidence: {
    type: 'list',
    of: 'text',
    description: 'What points to that cause: files, lines, log.',
  },
  confidence: { type: 'enum', enum: ['high', 'medium', 'low'] },
  suggestedRemediation: {
    type: 'text',
    optional: true,
    description: 'One of the remediations offered, by its name.',
  },
  guidance: {
    type: 'text',
    description: 'What the next session that fixes it should be told, ready to send.',
  },
};

/** The error a diagnosis is about: the last one of the batch in course — or of the run. */
function targetOf(context: ActionContext): RunStepRecord | null {
  const { run, definition, step } = context;
  const named = rawText(step, 'error');
  const item = itemAt(run, definition, step.name);
  const failed = run.steps.filter(
    (entry) =>
      entry.seq < context.seq &&
      entry.error !== null &&
      (named === null || entry.step === named) &&
      (item === null || entry.item?.index === item.index),
  );
  return failed.at(-1) ?? null;
}

/** What the session is asked: the error, the summary of the failure, the note of the batch. */
function promptOf(context: ActionContext, entry: RunStepRecord, error: RunError): string {
  const item = itemAt(context.run, context.definition, context.step.name);
  const summary = typeof entry.output?.['summary'] === 'string' ? entry.output['summary'] : '';
  return [
    'Diagnose why a step of an automated workflow failed. Do not change any file: read only.',
    `The step "${entry.step}" failed with "${error.kind}" ${JSON.stringify(error.params)}.`,
    'What the failure printed, as data:',
    '<<<',
    summary,
    '>>>',
    'What the session of the batch said it did, as data:',
    '<<<',
    item?.handoff?.summary ?? '',
    '>>>',
    'Look at the changes of the batch (git diff) and the files they touch.',
    `Suggest one of these remediations, by its name: ${error.remediations.join(', ')}.`,
    'Write the guidance as what the next session that fixes it should be told.',
  ].join('\n');
}

/** The error raised again, with what the diagnosis found — or without, when it found nothing (S-78). */
function raised(
  entry: RunStepRecord,
  error: RunError,
  diagnosis: RunDiagnosis | null,
  why: string | null = null,
): ActionOutcome {
  return {
    kind: 'failed',
    error: {
      kind: error.kind,
      // Where it failed, for a remediation to go back to — and why no diagnosis came, when none did.
      params: { ...error.params, step: entry.step, ...(why === null ? {} : { undiagnosed: why }) },
      details: error.details,
      log: error.log,
      diagnosis,
    },
    escalate: true,
  };
}

/** The diagnosis a turn answered, when it held its schema. */
function diagnosisOf(fact: WaitFact): RunDiagnosis | null {
  const structured = fact.data['structured'];
  if (
    fact.data['outcome'] !== 'completed' ||
    outputMismatch(DIAGNOSIS_DIALECT, structured) !== null
  ) {
    return null;
  }
  const raw = structured as Readonly<Record<string, unknown>>;
  return {
    probableCause: String(raw['probableCause']),
    evidence: (raw['evidence'] as unknown[]).map(String),
    confidence: raw['confidence'] as RunDiagnosis['confidence'],
    suggestedRemediation:
      typeof raw['suggestedRemediation'] === 'string' ? raw['suggestedRemediation'] : null,
    guidance: String(raw['guidance']),
  };
}

/**
 * `diagnose` (plan 34, B-15): a short session in `read-only` — the gate refuses every write, not
 * the prompt (S-77) — reads the error, the summary of the failure and the note of the batch, and
 * answers a structured diagnosis. **It fixes nothing**: the error is raised again with the diagnosis
 * in it, past the step's `onError`, and the loop escalates it to a person with the remediations.
 * A diagnosis that fails, or an engine with no structured output, raises the error as it was (S-78,
 * S-81).
 */
export class DiagnoseAction implements ActionHandler {
  readonly action = 'diagnose';

  constructor(private readonly sessions: WorkflowSessions) {}

  async start(context: ActionContext): Promise<ActionOutcome> {
    const target = targetOf(context);
    const error = runErrorOf(target?.error ?? null);
    if (target === null || error === null) {
      return { kind: 'succeeded', output: { diagnosed: false } };
    }
    const { run, definition } = context;
    const workspace = lastWorkspace(run);
    if (workspace === null) {
      return raised(target, error, null, 'noWorkspace');
    }
    await context.claimSession();
    let opened;
    try {
      opened = await this.sessions.open({
        ...openerOf(context),
        workspace,
        engine: definition.engine,
        model: null,
        effort: null,
        permissions: 'read-only',
        allow: [],
        outputSchema: jsonSchemaOf(DIAGNOSIS_DIALECT),
        resume: null,
      });
    } catch (cause) {
      // No structured output, or no room: the error goes on without a diagnosis, saying why (S-78, S-81).
      return raised(target, error, null, cause instanceof Error ? cause.name : 'unknown');
    }
    const session = {
      id: opened.sessionId,
      conversation: opened.conversation,
      title: null,
      workspace,
    };
    const prompt = promptOf(context, target, error);
    await this.sessions.prompt(session.id, run.userId, prompt);
    return { kind: 'waiting', wait: { kind: 'turn', reference: session.id }, session, prompt };
  }

  async resume(context: ActionContext, fact: WaitFact): Promise<ActionOutcome> {
    const target = targetOf(context) as RunStepRecord;
    const error = runErrorOf(target.error) as RunError;
    const session = entrySession(context);
    if (session !== null) {
      await this.sessions.close(session.id, context.run.userId);
    }
    return raised(target, error, fact.kind === 'turn' ? diagnosisOf(fact) : null);
  }
}
