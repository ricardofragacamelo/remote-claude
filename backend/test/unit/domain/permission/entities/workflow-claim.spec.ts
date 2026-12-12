import { describe, expect, it } from 'vitest';

import { UserId } from '@domain/auth';
import {
  PermissionNotClaimableError,
  PermissionRequest,
  claimable,
  confidenceReaches,
  sameAnswerer,
} from '@domain/permission';
import type { WorkflowAnswerer } from '@domain/permission';
import { SessionId } from '@domain/session';
import { SESSION_ID } from '../../../../support/builders/session.builder';
import { claudeTool } from '../../../../support/builders/tool.builder';

const now = new Date('2026-12-12T12:00:00.000Z');
const later = (ms: number) => new Date(now.getTime() + ms);
const owner = UserId.create('auth|owner');

const QUESTIONS = {
  questions: [
    {
      question: 'Which package manager?',
      header: 'Packages',
      multiSelect: false,
      options: [
        { label: 'pnpm', description: '' },
        { label: 'npm', description: '' },
      ],
    },
  ],
};

const ANSWERER: WorkflowAnswerer = {
  workflowId: 'workflow-1',
  workflowName: 'deps',
  runId: 'run-1',
  step: 'answer',
};

function aRequest(toolName: string, input: Record<string, unknown>): PermissionRequest {
  const tool = claudeTool(toolName, input);
  return PermissionRequest.open({
    id: 'request-1',
    sessionId: SessionId.create(SESSION_ID),
    userId: owner,
    projectPath: null,
    toolUseId: 'toolu-1',
    toolName,
    input,
    tool,
    interaction: tool.interaction ?? null,
    riskHint: 'read',
    requestedAt: now,
    expiresAt: later(10_000),
  });
}

const aQuestion = () => aRequest('AskUserQuestion', QUESTIONS);
const aPlan = () => aRequest('ExitPlanMode', { plan: '# Plan' });

describe('a request a workflow answers — plan 35, B-04', () => {
  it('is claimable only as a question or a plan, never as a tool — S-06', () => {
    expect(claimable(aQuestion())).toBe(true);
    expect(claimable(aPlan())).toBe(true);
    for (const [name, input] of [
      ['Bash', { command: 'ls' }],
      ['Edit', { file_path: '/a', old_string: 'a', new_string: 'b' }],
      ['mcp__github__create_issue', { title: 't' }],
    ] as const) {
      expect(claimable(aRequest(name, input))).toBe(false);
    }
  });

  it('is not claimable as a question nobody could read', () => {
    expect(claimable(aRequest('AskUserQuestion', { questions: [] }))).toBe(false);
  });

  it('takes the responder`s deadline and keeps the person`s wait for later', () => {
    const request = aQuestion();

    request.claim(ANSWERER, later(180_000), 600_000);

    expect(request.handledBy).toEqual(ANSWERER);
    expect(request.expiresAt).toEqual(later(180_000));
    expect(request.personalWaitMs).toBe(600_000);
    expect(request.isPending).toBe(true);
  });

  it('refuses a claim of a tool, of a settled request, and of one already taken — S-17', () => {
    const tool = aRequest('Bash', { command: 'ls' });
    expect(() => {
      tool.claim(ANSWERER, later(1), 1);
    }).toThrow(PermissionNotClaimableError);

    const settled = aQuestion();
    settled.resolve(PermissionRequest.expiry(now));
    expect(() => {
      settled.claim(ANSWERER, later(1), 1);
    }).toThrow(PermissionNotClaimableError);

    const taken = aQuestion();
    taken.claim(ANSWERER, later(1), 1);
    expect(() => {
      taken.claim({ ...ANSWERER, workflowId: 'other' }, later(1), 1);
    }).toThrow(PermissionNotClaimableError);

    const back = aQuestion();
    back.claim(ANSWERER, later(1), 1);
    back.handOver('unsure', null, later(5));
    expect(() => {
      back.claim(ANSWERER, later(1), 1);
    }).toThrow(PermissionNotClaimableError);
  });

  it('hands back once, with the recommendation and the person`s deadline', () => {
    const request = aQuestion();
    request.claim(ANSWERER, later(1_000), 600_000);
    const recommendation = {
      answers: [{ questionId: 'q1', selected: ['pnpm'], other: null }],
      why: 'the lockfile',
      confidence: 'low' as const,
    };

    expect(request.handOver('lowConfidence', recommendation, later(600_000))).toBe(true);
    expect(request.handledBy).toBeNull();
    expect(request.handedOverReason).toBe('lowConfidence');
    expect(request.recommendation).toEqual(recommendation);
    expect(request.expiresAt).toEqual(later(600_000));

    expect(request.handOver('timeout', null, later(1))).toBe(false);
    expect(request.handedOverReason).toBe('lowConfidence');
  });

  it('hands back nothing that nobody took, unless two workflows wanted it', () => {
    const untaken = aQuestion();
    expect(untaken.handOver('unsure', null, later(1))).toBe(false);

    const wanted = aQuestion();
    expect(wanted.handOver('conflict', null, wanted.expiresAt)).toBe(true);
    expect(wanted.handedOverReason).toBe('conflict');

    const settled = aQuestion();
    settled.claim(ANSWERER, later(1), 1);
    settled.resolve(PermissionRequest.expiry(now));
    expect(settled.handOver('timeout', null, later(1))).toBe(false);
  });

  it('extends nothing while a workflow answers it', () => {
    const request = aQuestion();
    request.claim(ANSWERER, later(1_000), 600_000);

    const extension = request.extend(60_000, 2, now);

    expect(extension.changed).toBe(false);
    expect(request.expiresAt).toEqual(later(1_000));
    expect(request.extensionsUsed).toBe(0);
  });

  it('tells the same workflow and run apart from another, and confidence from its floor', () => {
    expect(sameAnswerer(ANSWERER, { ...ANSWERER, step: 'other' })).toBe(true);
    expect(sameAnswerer(ANSWERER, { ...ANSWERER, runId: 'run-2' })).toBe(false);
    expect(sameAnswerer(ANSWERER, { ...ANSWERER, workflowId: 'w-2' })).toBe(false);
    expect(confidenceReaches('medium', 'medium')).toBe(true);
    expect(confidenceReaches('high', 'medium')).toBe(true);
    expect(confidenceReaches('low', 'medium')).toBe(false);
  });
});
