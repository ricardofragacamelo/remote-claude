import type { QuestionAnswer } from '@domain/engine';

/**
 * The workflow that took a question or a plan of a session to answer it (plan 35, D-01): which one,
 * by the name its owner gave it, and — once it runs — the run and the step that answer. The run and
 * the step are `null` while two workflows conflict and none runs.
 */
export interface WorkflowAnswerer {
  readonly workflowId: string;
  readonly workflowName: string;
  readonly runId: string | null;
  readonly step: string | null;
}

/**
 * Why a workflow handed a request back to the person (plan 35, D-02) — a closed code the client
 * translates, never a sentence.
 */
export const HAND_OVER_REASONS = [
  'unsure',
  'lowConfidence',
  'invalidAnswer',
  'invalidOutput',
  'timeout',
  'failed',
  'conflict',
] as const;

export type HandOverReason = (typeof HAND_OVER_REASONS)[number];

/** How sure a responder said it was (plan 35, D-18), weakest first. */
export const CONFIDENCES = ['low', 'medium', 'high'] as const;

export type Confidence = (typeof CONFIDENCES)[number];

/**
 * What a responder would have answered, handed to the person with the request (plan 35, D-24): the
 * answers of a question, or the decision on a plan. `why` is the agent's text.
 */
export interface PermissionRecommendation {
  readonly answers?: readonly QuestionAnswer[];
  readonly decision?: 'approve' | 'reject';
  readonly why: string | null;
  readonly confidence: Confidence;
}

/** Whether [a] and [b] are the same workflow answering in the same run. */
export function sameAnswerer(a: WorkflowAnswerer, b: WorkflowAnswerer): boolean {
  return a.workflowId === b.workflowId && a.runId === b.runId;
}

/** Whether [confidence] reaches [minimum] — `medium` reaches `medium` (S-79). */
export function confidenceReaches(confidence: Confidence, minimum: Confidence): boolean {
  return CONFIDENCES.indexOf(confidence) >= CONFIDENCES.indexOf(minimum);
}
