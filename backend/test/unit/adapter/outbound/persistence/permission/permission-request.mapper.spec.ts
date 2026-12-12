import { describe, expect, it } from 'vitest';

import { toRow } from '@adapter/outbound/persistence/permission/permission-request.mapper';
import { PermissionRequest } from '@domain/permission';
import {
  PERMISSION_NOW,
  PERMISSION_OWNER,
  PERMISSION_SESSION,
} from '../../../../../support/builders/permission.builder';
import { claudeTool } from '../../../../../support/builders/tool.builder';

const written = new Date('2026-09-19T12:00:05.000Z');

function aRequest(): PermissionRequest {
  return PermissionRequest.open({
    id: 'request-1',
    sessionId: PERMISSION_SESSION,
    userId: PERMISSION_OWNER,
    projectPath: null,
    toolUseId: 'toolu-1',
    toolName: 'Bash',
    input: { command: 'rm -rf build/' },
    tool: claudeTool('Bash', { command: 'rm -rf build/' }),
    riskHint: 'destructive',
    requestedAt: PERMISSION_NOW,
    expiresAt: new Date(PERMISSION_NOW.getTime() + 1_000),
  });
}

/**
 * The two writes of one row.
 *
 * One function rather than two, because the second differs from the first by exactly the
 * settlement: restating the other eleven columns for the update is how an `open` row and a
 * `settle` row come to disagree about the same request.
 */
describe('the permission request mapper', () => {
  it('writes a question as pending, with nothing decided', () => {
    expect(toRow(aRequest(), written)).toEqual({
      id: 'request-1',
      userId: PERMISSION_OWNER.value,
      sessionId: PERMISSION_SESSION.value,
      toolUseId: 'toolu-1',
      toolName: 'Bash',
      toolKind: 'shell',
      input: { command: 'rm -rf build/' },
      riskHint: 'destructive',
      status: 'pending',
      decision: null,
      reason: null,
      scope: null,
      resolvedBy: null,
      resolvedFrom: null,
      auto: null,
      ruleId: null,
      via: null,
      answers: null,
      answeredBy: null,
      handledBy: null,
      recommendation: null,
      handedOverReason: null,
      extensionsUsed: 0,
      requestedAt: PERMISSION_NOW,
      expiresAt: new Date(PERMISSION_NOW.getTime() + 1_000),
      resolvedAt: null,
      updatedAt: written,
    });
  });

  it('writes an answer with its author', () => {
    const request = aRequest();
    request.resolve({
      decision: 'deny',
      reason: 'not now',
      scope: 'session',
      resolvedBy: PERMISSION_OWNER,
      resolvedFrom: 'mobile',
      auto: false,
      at: written,
    });

    expect(toRow(request, written)).toMatchObject({
      status: 'resolved',
      decision: 'deny',
      reason: 'not now',
      scope: 'session',
      resolvedBy: PERMISSION_OWNER.value,
      resolvedFrom: 'mobile',
      auto: false,
      resolvedAt: written,
    });
  });

  it('writes the answers to a question as the contract carries them — plan 24, S-35', () => {
    const request = aRequest();
    request.resolve({
      decision: 'allow',
      reason: null,
      scope: 'once',
      resolvedBy: PERMISSION_OWNER,
      resolvedFrom: 'web',
      auto: false,
      answers: [
        { questionId: 'q1', selected: ['luxon'], other: null },
        { questionId: 'q2', selected: [], other: 'my own' },
      ],
      at: written,
    });

    expect(toRow(request, written)).toMatchObject({
      answers: [
        { questionId: 'q1', selected: ['luxon'] },
        { questionId: 'q2', selected: [], other: 'my own' },
      ],
    });
  });

  it('writes the deadline`s refusal as expired, by nobody', () => {
    const request = aRequest();
    request.resolve(PermissionRequest.expiry(written));

    expect(toRow(request, written)).toMatchObject({
      status: 'expired',
      decision: 'deny',
      reason: null,
      resolvedBy: null,
      resolvedFrom: null,
      auto: true,
    });
  });

  it('writes which rule answered, when one did — S-62', () => {
    const request = aRequest();
    request.resolve({
      decision: 'allow',
      reason: null,
      scope: 'always',
      resolvedBy: PERMISSION_OWNER,
      resolvedFrom: null,
      auto: true,
      ruleId: 'rule-7',
      at: written,
    });

    expect(toRow(request, written)).toMatchObject({
      auto: true,
      scope: 'always',
      ruleId: 'rule-7',
    });
  });

  it('keeps the count of extensions, so the history says how long it was held open', () => {
    const request = aRequest();
    request.extend(5_000, 2, PERMISSION_NOW);

    expect(toRow(request, written)).toMatchObject({
      extensionsUsed: 1,
      expiresAt: new Date(PERMISSION_NOW.getTime() + 5_000),
    });
  });

  it('writes what a workflow did with a question — taken, handed back, answered (plan 35, B-08)', () => {
    const input = {
      questions: [
        {
          question: 'Which?',
          header: 'Packages',
          multiSelect: false,
          options: [
            { label: 'pnpm', description: '' },
            { label: 'npm', description: '' },
          ],
        },
      ],
    };
    const tool = claudeTool('AskUserQuestion', input);
    const open = () =>
      PermissionRequest.open({
        ...{ id: 'request-2', sessionId: PERMISSION_SESSION, userId: PERMISSION_OWNER },
        projectPath: null,
        toolUseId: 'toolu-2',
        toolName: 'AskUserQuestion',
        input,
        tool,
        interaction: tool.interaction ?? null,
        riskHint: 'read',
        requestedAt: PERMISSION_NOW,
        expiresAt: PERMISSION_NOW,
      });
    const answerer = { workflowId: 'w', workflowName: 'deps', runId: null, step: null };

    const taken = open();
    taken.claim(answerer, written, 1);
    expect(toRow(taken, written)).toMatchObject({
      handledBy: { workflowId: 'w', workflowName: 'deps' },
      recommendation: null,
      handedOverReason: null,
    });

    const back = open();
    back.claim(answerer, written, 1);
    back.handOver('lowConfidence', { why: null, confidence: 'low', decision: 'approve' }, written);
    expect(toRow(back, written)).toMatchObject({
      handledBy: null,
      recommendation: { decision: 'approve', confidence: 'low' },
      handedOverReason: 'lowConfidence',
    });

    const answered = open();
    answered.claim(answerer, written, 1);
    answered.resolve({
      decision: 'allow',
      reason: null,
      scope: 'once',
      resolvedBy: PERMISSION_OWNER,
      resolvedFrom: null,
      auto: true,
      via: 'workflow',
      answeredBy: { ...answerer, runId: 'run-1', step: 'answer' },
      answers: [{ questionId: 'q1', selected: ['pnpm'], other: null }],
      at: written,
    });
    expect(toRow(answered, written)).toMatchObject({
      via: 'workflow',
      answeredBy: { workflowId: 'w', runId: 'run-1', step: 'answer' },
    });
  });
});
