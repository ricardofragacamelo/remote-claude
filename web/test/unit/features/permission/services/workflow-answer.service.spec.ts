import { describe, expect, it } from 'vitest';
import type { Envelope } from '@remote-claude/contracts';

import {
  HANDED_OVER_FRAME,
  readHandOver,
  readRecommendation,
  readWorkflowRef,
  toHandOver,
} from '@/features/permission/services/workflow-answer.service';

const frame = (type: string, payload?: Record<string, unknown>): Envelope =>
  ({ v: 1, kind: 'event', type, id: 'f-1', ts: '', payload }) as unknown as Envelope;

/** What the client reads of a workflow answering a request (plan 35, B-21): only what reads whole. */
describe('the frames of a workflow answering a request', () => {
  it('reads a workflow by its id and name, with its run and step when it answered', () => {
    expect(readWorkflowRef({ workflowId: 'w', workflowName: 'deps' })).toEqual({
      workflowId: 'w',
      workflowName: 'deps',
      runId: null,
      step: null,
    });
    expect(
      readWorkflowRef({ workflowId: 'w', workflowName: 'deps', runId: 'r', step: 's' }),
    ).toEqual({ workflowId: 'w', workflowName: 'deps', runId: 'r', step: 's' });
    expect(readWorkflowRef({ workflowId: 'w' })).toBeNull();
    expect(readWorkflowRef('w')).toBeNull();
  });

  it('reads a recommendation only with a confidence it knows, and a decision only approve or reject', () => {
    expect(readRecommendation({ decision: 'approve', why: 'fine', confidence: 'high' })).toEqual({
      answers: null,
      decision: 'approve',
      why: 'fine',
      confidence: 'high',
    });
    expect(readRecommendation({ decision: 'maybe', confidence: 'low' })).toMatchObject({
      decision: null,
    });
    expect(readRecommendation({ confidence: 'certain' })).toBeNull();
    expect(readRecommendation({})).toBeNull();
    expect(readRecommendation(null)).toBeNull();
  });

  it('reads a reason it does not know as a failure, and keeps only the conflicts that read', () => {
    expect(
      readHandOver({
        reason: 'bored',
        conflict: [{ workflowId: 'a', workflowName: 'A' }, { workflowId: 'b' }],
      }),
    ).toEqual({
      reason: 'failed',
      recommendation: null,
      conflict: [{ workflowId: 'a', workflowName: 'A', runId: null, step: null }],
    });
    expect(readHandOver({ reason: 'unsure' })).toEqual({
      reason: 'unsure',
      recommendation: null,
      conflict: [],
    });
    expect(readHandOver('unsure')).toBeNull();
  });

  it('reads a handover frame only whole, and no other frame', () => {
    const handedOver = { requestId: 'r', expiresAt: '2026-12-12T12:00:00Z', reason: 'timeout' };

    expect(toHandOver(frame(HANDED_OVER_FRAME, handedOver))).toMatchObject({
      requestId: 'r',
      handOver: { reason: 'timeout' },
    });
    expect(toHandOver(frame('permission.extended', handedOver))).toBeNull();
    expect(toHandOver(frame(HANDED_OVER_FRAME))).toBeNull();
    expect(toHandOver(frame(HANDED_OVER_FRAME, { requestId: 'r', reason: 'timeout' }))).toBeNull();
  });
});
