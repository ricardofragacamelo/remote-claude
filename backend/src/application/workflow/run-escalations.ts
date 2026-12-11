import { runErrorOf } from '@domain/workflow';
import type { RunDiagnosis, RunError, WorkflowDefinition } from '@domain/workflow';
import type { DecisionDesk } from './ports/decision-desk.port';
import type { RunItemRecord, RunStepRecord, StoredRun } from './ports/workflow-run.repository';
import { itemAt, itemText } from './run-items';

/** The keys of the decision of an escalated error: the backend writes none of its words (D-41). */
export const ESCALATION_KEYS = {
  title: 'workflow.decision.escalatedTitle',
  prompt: 'workflow.decision.escalatedPrompt',
} as const;

/** The key a remediation is named by, on a button and in a decision. */
export function remediationKey(name: string): string {
  return `workflow.remediation.${name}`;
}

/** How many options a question of the box takes (plan 31, D-04). */
const MAX_OPTIONS = 4;

/** The remediations a decision offers: the first the error offers, and `stop`, always (§11.3). */
function chosen(remediations: readonly string[]): readonly string[] {
  const others = remediations.filter((name) => name !== 'stop').slice(0, MAX_OPTIONS - 1);
  return [...others, 'stop'];
}

/** The key of what a remediation sets in motion, said before anybody chooses it (S-193). */
export function consequenceKey(name: string): string {
  return `workflow.consequence.${name}`;
}

/** The option of a remediation: its key, what it sets in motion, and the text guidance asks for. */
function optionOf(name: string, diagnosis: RunDiagnosis | null): Readonly<Record<string, unknown>> {
  const key = remediationKey(name);
  const consequence = consequenceKey(name);
  return {
    id: name,
    label: key,
    labelKey: key,
    consequence,
    consequenceKey: consequence,
    ...(name === 'retryWithGuidance'
      ? { needsText: true, prefill: diagnosis?.guidance ?? null }
      : {}),
  };
}

/** Whether [item] left a commit that no remediation took back — what has a diff to show. */
function committed(item: RunItemRecord | null): item is RunItemRecord {
  const commit = item?.commit as { readonly reverted?: unknown } | null | undefined;
  return commit !== null && commit !== undefined && commit.reverted !== true;
}

/**
 * What the decision shows to explain the error: the log of the verification, the diff of the batch
 * — its commit, when it left one (S-194) —, and the session.
 */
function evidenceOf(
  entry: RunStepRecord,
  error: RunError,
  item: RunItemRecord | null,
): { kind: string; ref: string }[] {
  const log = error.log ?? (entry.output?.['log'] as string | undefined) ?? null;
  return [
    ...(log === null ? [] : [{ kind: 'verification', ref: log }]),
    ...(committed(item) ? [{ kind: 'diff', ref: String(item.index) }] : []),
    ...(entry.session === null ? [] : [{ kind: 'session', ref: entry.session.id }]),
  ];
}

/**
 * The decision of an error a batch escalated (plan 34, B-18): what failed, the remediations it
 * offers as the options — retry with the guidance the diagnosis wrote, pre-filled —, what the
 * diagnosis recommends, and the evidence. Its answer applies the remediation (the listener of the
 * box); a remediation applied from the panel withdraws it.
 */
export class RunEscalations {
  constructor(private readonly desk: DecisionDesk) {}

  /** @returns the decision opened, or `null` when the error is no longer open */
  async open(
    run: StoredRun,
    definition: WorkflowDefinition,
    entry: RunStepRecord,
  ): Promise<string | null> {
    const error = runErrorOf(entry.error);
    if (error === null || !error.open) {
      return null;
    }
    const diagnosis = error.diagnosis as RunDiagnosis | null;
    const names = chosen(error.remediations);
    const suggested = diagnosis?.suggestedRemediation ?? null;
    const item = itemAt(run, definition, entry.step);
    return this.desk.open({
      userId: run.userId,
      runId: run.id,
      workflowName: run.workflowName,
      step: entry.step,
      seq: entry.seq,
      attempt: entry.attempt,
      escalation: true,
      title: ESCALATION_KEYS.title,
      titleKey: ESCALATION_KEYS.title,
      titleParams: {
        step: entry.step,
        error: error.kind,
        item: item === null ? '' : itemText(item),
      },
      context: null,
      questions: [
        {
          id: 'remediation',
          prompt: ESCALATION_KEYS.prompt,
          promptKey: ESCALATION_KEYS.prompt,
          kind: 'single',
          options: names.map((name) => optionOf(name, diagnosis)),
          ...(diagnosis !== null && suggested !== null && names.includes(suggested)
            ? {
                recommendation: {
                  option: suggested,
                  why: diagnosis.probableCause,
                  confidence: diagnosis.confidence,
                  ...(suggested === 'retryWithGuidance' ? { text: diagnosis.guidance } : {}),
                },
              }
            : {}),
        },
      ],
      evidence: evidenceOf(entry, error, item),
      blocks: 'item',
      deadline: null,
      onDeadline: null,
    });
  }

  /** Withdraws the decisions an error opened, once it was remedied another way (S-102). */
  async withdraw(run: StoredRun, seq: number): Promise<void> {
    for (const link of run.decisions.filter((candidate) => candidate.stepSeq === seq)) {
      await this.desk.supersede(link.decisionId, 'remedied');
    }
  }
}
