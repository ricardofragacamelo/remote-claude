import type { Envelope } from '@remote-claude/contracts';

import { isRecord, readText as text } from '@/shared/lib/json';
import type {
  HandOver,
  HandOverReason,
  WorkflowRecommendation,
  WorkflowRef,
} from '../types/permission';
import { deadlineIn, readAnswers } from './permission.service';

/** The frame a workflow hands a request back to the person with (plan 35, D-02). */
export const HANDED_OVER_FRAME = 'permission.handedOver';

/** The reasons this build can say; anything else reads as the generic one. */
const REASONS: readonly HandOverReason[] = [
  'unsure',
  'lowConfidence',
  'invalidAnswer',
  'invalidOutput',
  'timeout',
  'failed',
  'conflict',
];

const CONFIDENCES = new Set(['low', 'medium', 'high']);

/** A workflow the contract names — `handledBy`, `answeredBy`, a conflict —, or `null`. */
export function readWorkflowRef(value: unknown): WorkflowRef | null {
  if (!isRecord(value)) {
    return null;
  }
  const workflowId = text(value, 'workflowId');
  const workflowName = text(value, 'workflowName');
  return workflowId === null || workflowName === null
    ? null
    : { workflowId, workflowName, runId: text(value, 'runId'), step: text(value, 'step') };
}

/** What a workflow would have answered (D-24), or `null` when it said nothing that reads. */
export function readRecommendation(value: unknown): WorkflowRecommendation | null {
  if (!isRecord(value)) {
    return null;
  }
  const confidence = text(value, 'confidence');
  if (confidence === null || !CONFIDENCES.has(confidence)) {
    return null;
  }
  const decision = text(value, 'decision');
  return {
    answers: readAnswers(value['answers']),
    decision: decision === 'approve' || decision === 'reject' ? decision : null,
    why: text(value, 'why'),
    confidence: confidence as WorkflowRecommendation['confidence'],
  };
}

function reasonOf(value: string | null): HandOverReason {
  return REASONS.find((reason) => reason === value) ?? 'failed';
}

/** Why a request came back, and what the workflow would have answered — `null` when it did not. */
export function readHandOver(value: unknown): HandOver | null {
  if (!isRecord(value)) {
    return null;
  }
  return {
    reason: reasonOf(text(value, 'reason')),
    recommendation: readRecommendation(value['recommendation']),
    conflict: Array.isArray(value['conflict'])
      ? value['conflict'].flatMap((entry) => {
          const ref = readWorkflowRef(entry);
          return ref === null ? [] : [ref];
        })
      : [],
  };
}

/** A `permission.handedOver` frame, for the card already on screen — or `null`. */
export function toHandOver(
  frame: Envelope,
): { readonly requestId: string; readonly expiresAt: string; readonly handOver: HandOver } | null {
  const head = deadlineIn(frame, HANDED_OVER_FRAME);
  const handOver = head === null ? null : readHandOver(frame.payload);
  return head === null || handOver === null ? null : { ...head, handOver };
}
