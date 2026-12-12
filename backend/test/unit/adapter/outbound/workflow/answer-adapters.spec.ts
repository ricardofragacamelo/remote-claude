import { describe, expect, it, vi } from 'vitest';

import { PermissionQuestionAnswers } from '@adapter/outbound/workflow/permission-question-answers';
import { SessionModeSetterAdapter } from '@adapter/outbound/workflow/session-mode-setter';
import {
  RESPONDER_ASKS,
  WorkflowQuestionResponder,
} from '@adapter/outbound/workflow/workflow-question-responder';
import type {
  AnswerAsWorkflowUseCase,
  HandOverToHumanUseCase,
  PermissionRequestRepository,
} from '@application/permission';
import { PermissionRegistry } from '@application/permission';
import type { SetSessionPermissionModeUseCase } from '@application/session';
import { Responders } from '@application/workflow';
import type {
  AnswerClaim,
  AnswerClaims,
  ProfileAnswers,
  ProfileClaim,
  ProfileRequest,
  TriggerFact,
} from '@application/workflow';
import { PermissionNotClaimedError, PermissionRequest } from '@domain/permission';
import { SessionId } from '@domain/session';
import { PERMISSION_NOW, PERMISSION_OWNER } from '../../../../support/builders/permission.builder';
import { SESSION_ID, aRegistry, aSession } from '../../../../support/builders/session.builder';
import { claudeTool } from '../../../../support/builders/tool.builder';

const QUESTIONS = {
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

function aRequest(toolName = 'AskUserQuestion', input: Record<string, unknown> = QUESTIONS) {
  const tool = claudeTool(toolName, input);
  return PermissionRequest.open({
    id: 'req-1',
    sessionId: SessionId.create(SESSION_ID),
    userId: PERMISSION_OWNER,
    projectPath: null,
    toolUseId: 'toolu-1',
    toolName,
    input,
    tool,
    interaction: tool.interaction ?? null,
    riskHint: 'read',
    requestedAt: PERMISSION_NOW,
    expiresAt: PERMISSION_NOW,
  });
}

/** The workflows of the owner, as a script: what they say, and the facts they were shown. */
function claims(said: AnswerClaim): { claims: AnswerClaims; facts: TriggerFact[] } {
  const facts: TriggerFact[] = [];
  return {
    facts,
    claims: {
      claim: (_requestId: string, fact: TriggerFact) => {
        facts.push(fact);
        return Promise.resolve(said);
      },
    } as unknown as AnswerClaims,
  };
}

describe('the responder of the workflow module — plan 35, B-10', () => {
  it('shows a question to the workflows as the fact of its session, and says who took it — S-51', async () => {
    const { registry } = aRegistry();
    const script = claims({
      kind: 'claimed',
      workflowId: 'w',
      workflowName: 'deps',
      runId: 'run-1',
      step: 'answer',
      respondWithinMs: 60_000,
    });

    const outcome = await new WorkflowQuestionResponder(
      script.claims,
      registry,
      new Responders(2),
    ).claim(aRequest());

    expect(outcome).toEqual({
      kind: 'claimed',
      answerer: { workflowId: 'w', workflowName: 'deps', runId: 'run-1', step: 'answer' },
      respondWithinMs: 60_000,
    });
    expect(script.facts[0]).toMatchObject({
      on: 'session.questionAsked',
      eventId: 'answer:req-1',
      data: { requestId: 'req-1', questions: [expect.objectContaining({ header: 'Packages' })] },
    });
  });

  it('shows a plan as `session.planProposed`, with its text', async () => {
    const { registry } = aRegistry();
    const script = claims({ kind: 'none', reason: 'noWorkflow' });

    const outcome = await new WorkflowQuestionResponder(
      script.claims,
      registry,
      new Responders(2),
    ).claim(aRequest('ExitPlanMode', { plan: '# Plan' }));

    expect(outcome).toEqual({ kind: 'none' });
    expect(script.facts[0]).toMatchObject({ on: 'session.planProposed', data: { plan: '# Plan' } });
  });

  it('shows a question with no list and a plan with no text as they are', async () => {
    const { registry } = aRegistry();
    const script = claims({ kind: 'none', reason: 'noWorkflow' });
    const responder = new WorkflowQuestionResponder(script.claims, registry, new Responders(2));
    const question = aRequest();
    Object.defineProperty(question, 'interaction', {
      value: { kind: 'question', malformed: false },
    });
    const plan = aRequest('ExitPlanMode', { plan: '# Plan' });
    Object.defineProperty(plan, 'interaction', { value: { kind: 'plan' } });

    await responder.claim(question);
    await responder.claim(plan);

    expect(script.facts.map((fact) => fact.data['questions'] ?? fact.data['plan'])).toEqual([
      [],
      null,
    ]);
  });

  it('says a conflict with the workflows that wanted it — S-53', async () => {
    const { registry } = aRegistry();
    const script = claims({
      kind: 'conflict',
      workflows: [
        { workflowId: 'a', workflowName: 'A' },
        { workflowId: 'b', workflowName: 'B' },
      ],
    });

    expect(
      await new WorkflowQuestionResponder(script.claims, registry, new Responders(2)).claim(
        aRequest(),
      ),
    ).toEqual({
      kind: 'conflict',
      workflows: [
        { workflowId: 'a', workflowName: 'A', runId: null, step: null },
        { workflowId: 'b', workflowName: 'B', runId: null, step: null },
      ],
    });
  });

  it('refuses what a responder itself asks, without showing it to any workflow — S-72', async () => {
    const script = claims({ kind: 'none', reason: 'noWorkflow' });
    const responders = new Responders(2);
    responders.reserve();
    responders.opened(SESSION_ID, 'req-0');

    const outcome = await new WorkflowQuestionResponder(
      script.claims,
      aRegistry().registry,
      responders,
    ).claim(aRequest());

    expect(outcome).toEqual({ kind: 'refused', reason: RESPONDER_ASKS });
    expect(script.facts).toEqual([]);
  });

  it('takes nothing of a session no longer live, nor of a tool', async () => {
    const script = claims({ kind: 'none', reason: 'noWorkflow' });
    const empty = aRegistry([]).registry;

    expect(
      await new WorkflowQuestionResponder(script.claims, empty, new Responders(2)).claim(
        aRequest(),
      ),
    ).toEqual({
      kind: 'none',
    });
    expect(
      await new WorkflowQuestionResponder(
        script.claims,
        aRegistry().registry,
        new Responders(2),
      ).claim(aRequest('Bash', { command: 'ls' })),
    ).toEqual({ kind: 'none' });
    expect(script.facts).toEqual([]);
  });
});

describe('the questions of a session a run opened — plan 35, B-17', () => {
  const answerer = { workflowId: 'w', workflowName: 'Lotes', runId: 'run-1', step: 'architect' };

  /** A session the run `run-1` opened, live; and its profile, saying [said]. */
  function ofRun(said: ProfileClaim) {
    const { registry } = aRegistry([
      aSession({ startedBy: { kind: 'workflow', runId: 'run-1', item: null, depth: 1 } }),
    ]);
    const asked: ProfileRequest[] = [];
    const profiles = {
      claim: (request: ProfileRequest) => {
        asked.push(request);
        return Promise.resolve(said);
      },
    } as unknown as ProfileAnswers;
    const script = claims({ kind: 'none', reason: 'noWorkflow' });
    return {
      asked,
      facts: script.facts,
      responder: new WorkflowQuestionResponder(
        script.claims,
        registry,
        new Responders(2),
        profiles,
      ),
    };
  }

  it('gives a question and a plan to the run that owns the session, never to a trigger — S-92', async () => {
    const taken = ofRun({ kind: 'claimed', answerer, respondWithinMs: 180_000 });

    expect(await taken.responder.claim(aRequest())).toEqual({
      kind: 'claimed',
      answerer,
      respondWithinMs: 180_000,
    });
    await taken.responder.claim(aRequest('ExitPlanMode', { plan: '# Plan' }));

    expect(taken.asked.map((request) => [request.runId, request.kind, request.requestId])).toEqual([
      ['run-1', 'question', 'req-1'],
      ['run-1', 'plan', 'req-1'],
    ]);
    expect(taken.facts).toEqual([]);
  });

  it('leaves to the person what the profile of the run does not take — S-95', async () => {
    const left = ofRun({ kind: 'none', reason: 'profile' });

    expect(await left.responder.claim(aRequest())).toEqual({ kind: 'none' });
    expect(left.facts).toEqual([]);
  });
});

describe('a run answering through the permission module — plan 35, B-06', () => {
  const answerer = { workflowId: 'w', workflowName: 'deps', runId: 'run-1', step: 'answer' };

  function adapter(
    execute: AnswerAsWorkflowUseCase['execute'],
    registry = new PermissionRegistry(),
  ): { answers: PermissionQuestionAnswers; handOver: ReturnType<typeof vi.fn> } {
    const handOver = vi.fn(() => Promise.resolve(true));
    return {
      handOver,
      answers: new PermissionQuestionAnswers(
        { execute } as unknown as AnswerAsWorkflowUseCase,
        { execute: handOver } as unknown as HandOverToHumanUseCase,
        registry,
      ),
    };
  }

  it('says what the answer came to, and a request not its own as not claimed', async () => {
    const answered = adapter(() =>
      Promise.resolve({ kind: 'answered', resolution: PermissionRequest.expiry(PERMISSION_NOW) }),
    );
    const refused = adapter(() => Promise.reject(new PermissionNotClaimedError('req-1')));
    const broken = adapter(() => Promise.reject(new Error('database down')));
    const command = { requestId: 'req-1', answerer, decision: 'allow' as const };

    expect(await answered.answers.answer(command)).toBe('answered');
    expect(await refused.answers.answer(command)).toBe('notClaimed');
    await expect(broken.answers.answer(command)).rejects.toThrow('database down');
  });

  it('counts the refusals of a step of the run in the history, and none with no history — S-101', async () => {
    const counted = vi.fn(() => Promise.resolve(2));
    const unused = { execute: () => Promise.reject(new Error('unused')) };
    const withHistory = new PermissionQuestionAnswers(
      unused as unknown as AnswerAsWorkflowUseCase,
      unused as unknown as HandOverToHumanUseCase,
      new PermissionRegistry(),
      { countWorkflowRefusals: counted } as unknown as PermissionRequestRepository,
    );

    expect(await withHistory.refusals(['s-1', 's-2'], 'run-1', 'reviewer')).toBe(2);
    expect(counted).toHaveBeenCalledWith(['s-1', 's-2'], 'run-1', 'reviewer');
    const without = adapter(() => Promise.reject(new Error('unused'))).answers;
    expect(await without.refusals(['s-1'], 'run-1', 'reviewer')).toBe(0);
  });

  it('hands a request back through the permission module', async () => {
    const { answers, handOver } = adapter(() => Promise.reject(new Error('unused')));

    expect(await answers.handOver('req-1', 'unsure', null)).toBe(true);
    expect(handOver).toHaveBeenCalledWith({
      requestId: 'req-1',
      reason: 'unsure',
      recommendation: null,
    });
  });

  it('says where the request stands for the run', () => {
    const registry = new PermissionRegistry();
    const { answers } = adapter(() => Promise.reject(new Error('unused')), registry);
    const taken = aRequest();
    taken.claim(answerer, PERMISSION_NOW, 1);
    registry.add(taken);

    expect(answers.state('nope', answerer)).toBe('unknown');
    expect(answers.state('req-1', answerer)).toBe('claimed');
    expect(answers.state('req-1', { ...answerer, runId: 'run-2' })).toBe('handedOver');
    taken.resolve(PermissionRequest.expiry(PERMISSION_NOW));
    expect(answers.state('req-1', answerer)).toBe('settled');
  });

  it('puts a session in the mode a plan goes on in, in the owner`s name — D-14', async () => {
    const execute = vi.fn(() => Promise.resolve());
    const setter = new SessionModeSetterAdapter({
      execute,
    } as unknown as SetSessionPermissionModeUseCase);

    await setter.set(SessionId.create(SESSION_ID), 'acceptEdits', PERMISSION_OWNER);

    expect(execute).toHaveBeenCalledWith(SESSION_ID, 'acceptEdits', PERMISSION_OWNER);
  });
});
