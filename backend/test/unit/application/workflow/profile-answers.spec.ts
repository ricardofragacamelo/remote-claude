import { beforeEach, describe, expect, it } from 'vitest';

import {
  PROFILE_ROLES,
  ProfileAnswers,
  ResponderAction,
  Responders,
  batchSessions,
} from '@application/workflow';
import type {
  ClaimState,
  QuestionAnswerCommand,
  QuestionAnswerResult,
  QuestionAnswers,
  StoredRun,
  WorkflowRunRepository,
} from '@application/workflow';
import type { WorkflowDefinition } from '@domain/workflow';
import { FixedClock } from '../../../support/fakes/fixed-clock';
import { ManualScheduler } from '../../../support/fakes/manual-scheduler';
import { FakeWorkflowSessions } from '../../../support/workflow/actions-harness';
import { run } from '../../../support/workflow/action-context';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

const NOW = new Date('2026-12-12T12:00:00.000Z');

const QUESTION = {
  kind: 'question',
  malformed: false,
  questions: [
    {
      id: 'q1',
      header: 'Store',
      prompt: 'Where does the store live?',
      multiSelect: false,
      options: [
        { label: 'home', description: '' },
        { label: 'project', description: '' },
      ],
    },
  ],
};

class ScriptedAnswers implements QuestionAnswers {
  readonly answered: QuestionAnswerCommand[] = [];
  refused = 0;

  answer(command: QuestionAnswerCommand): Promise<QuestionAnswerResult> {
    this.answered.push(command);
    return Promise.resolve('answered');
  }

  handOver(): Promise<boolean> {
    return Promise.resolve(true);
  }

  state(): ClaimState {
    return 'claimed';
  }

  refusals(): Promise<number> {
    return Promise.resolve(this.refused);
  }
}

/** A run of batches, on the profile [autonomy], with the batch session `S-batch`. */
function aRun(autonomy: string, extra = ''): { stored: StoredRun; definition: WorkflowDefinition } {
  const definition = definitionOf(
    workflowText(
      `autonomy: ${autonomy}\n${extra}steps:\n  work: { action: session.start, workspace: /w, prompt: p, permissions: ask-human }`,
    ),
  ).definition;
  const stored = run({
    workflowName: 'Work',
    steps: [
      {
        seq: 1,
        step: 'work',
        status: 'waiting',
        item: { index: 2, value: 'parser' },
        session: { id: 'S-batch', conversation: null, title: null, workspace: '/w' },
      } as never,
      {
        seq: 2,
        step: 'work',
        status: 'failed',
        item: { index: 2, value: 'parser' },
        session: { id: 'S-earlier', conversation: null, title: null, workspace: '/w' },
      } as never,
    ],
  });
  return { stored, definition };
}

describe('the responders of the profiles — plan 35, B-17, B-18', () => {
  let sessions: FakeWorkflowSessions;
  let answers: ScriptedAnswers;
  let scheduler: ManualScheduler;
  let observed: string[];

  const profilesOf = (stored: StoredRun | null, definition: WorkflowDefinition | null) => {
    const runs = { read: () => Promise.resolve(stored) } as unknown as WorkflowRunRepository;
    const clock = new FixedClock(NOW);
    const responders = new Responders(2);
    return new ProfileAnswers(
      runs,
      { definitionOf: () => Promise.resolve(definition) },
      {
        question: new ResponderAction('question.answer', sessions, answers, responders, clock),
        plan: new ResponderAction('plan.decide', sessions, answers, responders, clock),
      },
      answers,
      scheduler,
      clock,
      (_runId, requestId, said) => {
        observed.push(`${requestId}:${said}`);
      },
    );
  };

  const request = (kind: 'question' | 'plan' = 'question') => ({
    runId: 'run-1',
    sessionId: 'S-batch',
    requestId: 'req-1',
    kind,
    interaction: kind === 'question' ? QUESTION : { kind: 'plan', markdown: '# Plan' },
    workspace: '/w',
  });

  beforeEach(() => {
    sessions = new FakeWorkflowSessions();
    answers = new ScriptedAnswers();
    scheduler = new ManualScheduler();
    observed = [];
  });

  it('leaves every question and plan to the person when supervised — S-95', async () => {
    const { stored, definition } = aRun('supervised');
    const profiles = profilesOf(stored, definition);

    expect(await profiles.claim(request('question'))).toEqual({ kind: 'none', reason: 'profile' });
    expect(await profiles.claim(request('plan'))).toEqual({ kind: 'none', reason: 'profile' });
  });

  it.each([
    ['balanced', 'question', 'architect'],
    ['balanced', 'plan', 'reviewer'],
    ['autonomous', 'question', 'architect'],
    ['autonomous', 'plan', 'reviewer'],
  ] as const)(
    'gives a %s %s to the %s, as the run that owns the session — S-91, S-92',
    async (profile, kind, who) => {
      const { stored, definition } = aRun(profile);

      const claim = await profilesOf(stored, definition).claim(request(kind));

      expect(claim).toEqual({
        kind: 'claimed',
        answerer: { workflowId: 'wf-1', workflowName: 'Work', runId: 'run-1', step: who },
        respondWithinMs: 180_000,
      });
    },
  );

  it('opens the architect read-only, in the folder of the batch, after the claim — B-17', async () => {
    const { stored, definition } = aRun('balanced');
    const profiles = profilesOf(stored, definition);

    await profiles.claim(request('question'));
    expect(sessions.opened).toEqual([]);
    scheduler.fire();
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(sessions.opened[0]).toMatchObject({
      permissions: 'read-only',
      workspace: '/w',
      runId: 'run-1',
    });
    expect(sessions.prompts[0]?.text.startsWith(PROFILE_ROLES.architect)).toBe(true);
    expect(sessions.prompts[0]?.text).toContain('The batch in course is "parser".');
    expect(profiles.isAnswering('S1')).toBe(true);

    await profiles.turnEnded('S1', {
      kind: 'turn',
      reference: 'S1',
      data: {
        outcome: 'completed',
        structured: { q1: 'project', why: 'spec', confidence: 'high' },
      },
    });

    expect(answers.answered[0]).toMatchObject({
      requestId: 'req-1',
      answerer: { runId: 'run-1', step: 'architect' },
      answers: [{ questionId: 'q1', selected: ['project'], other: null }],
    });
    expect(profiles.isAnswering('S1')).toBe(false);
    expect(observed).toContain('req-1:succeeded');
    await profiles.turnEnded('S-unknown', { kind: 'turn', reference: null, data: {} });
  });

  it('gives a plan to the person after 2 refusals of its batch when balanced — S-93', async () => {
    const { stored, definition } = aRun('balanced');
    const profiles = profilesOf(stored, definition);

    answers.refused = 1;
    expect((await profiles.claim(request('plan'))).kind).toBe('claimed');
    answers.refused = 2;
    expect(await profiles.claim(request('plan'))).toEqual({
      kind: 'none',
      reason: 'refusedEnough',
    });
  });

  it('after 3 when autonomous — S-94', async () => {
    const { stored, definition } = aRun('autonomous');
    const profiles = profilesOf(stored, definition);

    answers.refused = 2;
    expect((await profiles.claim(request('plan'))).kind).toBe('claimed');
    answers.refused = 3;
    expect((await profiles.claim(request('plan'))).kind).toBe('none');
  });

  it('counts the refusals of every attempt of the batch — S-94, S-101', () => {
    const { stored } = aRun('autonomous');

    expect(batchSessions(stored, 'S-batch')).toEqual(['S-batch', 'S-earlier']);
    expect(batchSessions(stored, 'S-new')).toEqual(['S-new']);
  });

  it('takes the questions and leaves the plans to the person — S-99', async () => {
    const { stored, definition } = aRun('{ profile: balanced, plans: human }');
    const profiles = profilesOf(stored, definition);

    expect((await profiles.claim(request('question'))).kind).toBe('claimed');
    expect((await profiles.claim(request('plan'))).kind).toBe('none');
  });

  it('answers with the role, the confidence, the model and the effort the workflow wrote — S-99, B-20', async () => {
    const { stored, definition } = aRun(
      'autonomous',
      'responders:\n  architect: { prompt: "You are the CLI expert.", minConfidence: high, model: m, effort: max }\n',
    );
    const profiles = profilesOf(stored, definition);

    await profiles.claim(request('question'));
    scheduler.fire();
    await new Promise<void>((resolve) => setImmediate(resolve));

    expect(sessions.prompts[0]?.text.startsWith('You are the CLI expert.')).toBe(true);
    expect(sessions.opened[0]).toMatchObject({ model: 'm', effort: 'max' });
  });

  it('takes nothing of a run that is gone', async () => {
    expect(await profilesOf(null, null).claim(request())).toEqual({
      kind: 'none',
      reason: 'noRun',
    });
  });

  it('looks again for a place, and answers once there is one', async () => {
    const { stored, definition } = aRun('balanced');
    const profiles = profilesOf(stored, definition);
    sessions.capacity = 0;

    await profiles.claim(request('question'));
    scheduler.fire();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(sessions.opened).toEqual([]);

    sessions.capacity = 5;
    scheduler.fire();
    await new Promise<void>((resolve) => setImmediate(resolve));
    expect(sessions.opened).toHaveLength(1);
  });
});
