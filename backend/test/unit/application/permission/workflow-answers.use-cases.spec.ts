import { beforeEach, describe, expect, it } from 'vitest';

import { PermissionNotClaimedError, PermissionReasonRequiredError } from '@domain/permission';
import type { PermissionRecommendation, WorkflowAnswerer } from '@domain/permission';
import type { PermissionMode } from '@domain/session';
import {
  PERMISSION_NOW,
  PERMISSION_OWNER,
  TEST_PERMISSION_SETTINGS,
  aPermissionModule,
  aPermissionQuestion,
} from '../../../support/builders/permission.builder';
import type { PermissionHarness } from '../../../support/builders/permission.builder';
import { NO_QUESTION_RESPONDER, QuestionResponders } from '@application/permission';
import { ANSWERER } from '../../../support/fakes/fake-question-responder';

/** An `AskUserQuestion` as the engine hands it over: two questions, one multiple. */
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
    {
      question: 'Which checks?',
      header: 'Checks',
      multiSelect: true,
      options: [
        { label: 'Lint', description: '' },
        { label: 'Tests', description: '' },
        { label: 'Types', description: '' },
        { label: 'Format', description: '' },
      ],
    },
  ],
};

const PNPM = { questionId: 'q1', selected: ['pnpm'], other: null };
const LINT = { questionId: 'q2', selected: ['Lint'], other: null };
const ANSWERS = [PNPM, LINT];

const asking = (permissionMode: PermissionMode = 'ask') =>
  aPermissionQuestion({ toolName: 'AskUserQuestion', input: QUESTIONS, permissionMode });

const proposing = () =>
  aPermissionQuestion({ toolName: 'ExitPlanMode', input: { plan: '# Plan\n\n1. Do it' } });

/** Lets the promises queued so far run. */
const settle = () => new Promise<void>((resolve) => setImmediate(resolve));

describe('a workflow answering a question or a plan — plan 35, F1', () => {
  let harness: PermissionHarness;

  beforeEach(() => {
    harness = aPermissionModule(TEST_PERMISSION_SETTINGS, { workflows: true });
  });

  describe('taking the request — B-05', () => {
    it('marks the card, arms the responder`s deadline and holds the push — S-08', async () => {
      harness.responder.claims(ANSWERER, 180_000);

      const outcome = await harness.request.execute(asking());

      expect(outcome.kind).toBe('pending');
      expect(harness.broadcaster.last('permission.requested')).toMatchObject({
        requestId: 'request-1',
        handledBy: {
          workflowId: 'workflow-1',
          workflowName: 'deps',
          runId: 'run-1',
          step: 'answer',
        },
        expiresAt: new Date(PERMISSION_NOW.getTime() + 180_000).toISOString(),
      });
      expect(harness.events.askedIds).toEqual([]);
      expect(harness.events.claimedEvents.map((event) => event.request.id)).toEqual(['request-1']);
      expect(harness.scheduler.armed).toBe(1);
      expect(harness.scheduler.delays).toContain(180_000);
      expect(harness.scheduler.delays).not.toContain(TEST_PERMISSION_SETTINGS.questionTimeoutMs);
      expect(harness.requests.updated).toContain('request-1');
      expect(harness.responder.asked[0]?.userId).toEqual(PERMISSION_OWNER);
    });

    it('goes on as always when nobody takes it — the regression, S-09', async () => {
      await harness.request.execute(asking());

      expect(harness.broadcaster.last('permission.requested')).not.toHaveProperty('handledBy');
      expect(harness.events.askedIds).toEqual(['request-1']);
      expect(harness.scheduler.armed).toBe(1);
      expect(harness.scheduler.delays).toContain(TEST_PERMISSION_SETTINGS.questionTimeoutMs);
    });

    it('never asks the port about a tool — S-06, S-07', async () => {
      harness.responder.claims();

      await harness.request.execute(aPermissionQuestion());

      expect(harness.responder.asked).toEqual([]);
      expect(harness.broadcaster.last('permission.requested')).not.toHaveProperty('handledBy');
    });

    it('lets what answers before it — the session`s own policy — settle it unasked — S-10', async () => {
      // No rule can name a question (`question` is no kind of a rule), so what answers first is the
      // policy of a session with nobody to ask: it refuses, and the port is never asked (D-07).
      harness.responder.claims();

      const outcome = await harness.request.execute({
        ...asking(),
        approval: { policy: 'rulesOnly', allow: [] },
      });

      expect(harness.responder.asked).toEqual([]);
      expect(outcome.kind).toBe('settled');
    });

    it('takes a question in Permitir tudo and in read-only, which answer none — S-11', async () => {
      harness.responder.claims();
      await harness.request.execute(asking('allowAll'));
      await harness.request.execute({ ...asking('readOnly'), requestId: 'request-2' });

      expect(harness.responder.asked.map((request) => request.id)).toEqual([
        'request-1',
        'request-2',
      ]);
    });

    it('refuses at once what a responder itself asks, with why, and asks nobody — S-72', async () => {
      harness.responder.refuses('Do not ask: answer with "unsure" instead.');

      const outcome = await harness.request.execute(asking());

      expect(outcome).toMatchObject({
        kind: 'settled',
        resolution: {
          decision: 'deny',
          via: 'workflow',
          reason: expect.stringContaining('unsure'),
        },
      });
      expect(harness.events.askedIds).toEqual([]);
      expect(harness.broadcaster.types).toEqual(['permission.resolved']);
    });

    it('asks the person when the port throws, and says so — S-13', async () => {
      harness.responder.fails(new Error('index unavailable'));

      await harness.request.execute(asking());

      expect(harness.claimFailures).toHaveLength(1);
      expect(harness.events.askedIds).toEqual(['request-1']);
      expect(harness.broadcaster.last('permission.requested')).not.toHaveProperty('handledBy');
    });

    it('asks the person when the port does not answer in time — S-14', async () => {
      harness.responder.hangs();

      const pending = harness.request.execute(asking());
      await settle();
      harness.scheduler.fire();
      const outcome = await pending;

      expect(outcome.kind).toBe('pending');
      expect(harness.claimFailures).toHaveLength(1);
      expect(harness.events.askedIds).toEqual(['request-1']);
    });

    it('asks the person, and says who conflicted, when two workflows want it — S-15', async () => {
      const other: WorkflowAnswerer = {
        ...ANSWERER,
        workflowId: 'workflow-2',
        runId: null,
        step: null,
      };
      harness.responder.conflicts([{ ...ANSWERER, runId: null, step: null }, other]);

      await harness.request.execute(asking());

      expect(harness.events.askedIds).toEqual(['request-1']);
      expect(harness.broadcaster.types).toEqual(['permission.requested', 'permission.handedOver']);
      expect(harness.broadcaster.last('permission.handedOver')).toMatchObject({
        requestId: 'request-1',
        reason: 'conflict',
        conflict: [{ workflowId: 'workflow-1' }, { workflowId: 'workflow-2' }],
      });
      expect(harness.events.handedOverEvents.map((event) => event.reason)).toEqual(['conflict']);
    });

    it('hands back at the responder`s deadline, and the person`s starts there in full — S-16', async () => {
      harness.responder.claims(ANSWERER, 180_000);
      await harness.request.execute(asking());
      harness.clock.advance(180_000);

      harness.scheduler.fire();
      await settle();

      const payload = harness.broadcaster.last('permission.handedOver');
      expect(payload).toMatchObject({ reason: 'timeout' });
      const expected =
        PERMISSION_NOW.getTime() + 180_000 + TEST_PERMISSION_SETTINGS.questionTimeoutMs;
      expect(payload?.['expiresAt']).toBe(new Date(expected).toISOString());
      expect(harness.events.askedIds).toEqual(['request-1']);
      expect(harness.events.asked[0]?.handedOver).toBe(true);
      expect(harness.scheduler.armed).toBe(1);
    });
  });

  describe('the answer of the workflow — B-06', () => {
    const answer = (overrides: Record<string, unknown> = {}) =>
      harness.answerAsWorkflow.execute({
        requestId: 'request-1',
        answerer: ANSWERER,
        decision: 'allow',
        answers: ANSWERS,
        ...overrides,
      });

    beforeEach(() => {
      harness.responder.claims();
    });

    it('settles a valid answer as the workflow`s, with the owner as its author — S-18', async () => {
      await harness.request.execute(asking());

      const outcome = await answer();

      expect(outcome.kind).toBe('answered');
      expect(harness.broadcaster.last('permission.resolved')).toEqual({
        requestId: 'request-1',
        decision: 'allow',
        auto: true,
        resolvedBy: PERMISSION_OWNER.value,
        toolUseId: 'toolu-1',
        via: 'workflow',
        answers: [
          { questionId: 'q1', selected: ['pnpm'] },
          { questionId: 'q2', selected: ['Lint'] },
        ],
        answeredBy: {
          workflowId: 'workflow-1',
          workflowName: 'deps',
          runId: 'run-1',
          step: 'answer',
        },
      });
      expect(harness.events.requestIds).toEqual(['request-1']);
      expect(harness.scheduler.armed).toBe(0);
    });

    it('takes the most a question allows: four choices of a multiple one — S-19', async () => {
      await harness.request.execute(asking());

      const outcome = await answer({
        answers: [
          PNPM,
          { questionId: 'q2', selected: ['Lint', 'Tests', 'Types', 'Format'], other: null },
        ],
      });

      expect(outcome.kind).toBe('answered');
    });

    it.each([
      [
        'a label that is not an option',
        [{ questionId: 'q1', selected: ['yarn'], other: null }, LINT],
      ],
      ['a question left out', [PNPM]],
      [
        'two choices on a single one',
        [{ questionId: 'q1', selected: ['pnpm', 'npm'], other: null }, LINT],
      ],
    ])('hands back %s instead of settling it — S-20', async (_case, answers) => {
      await harness.request.execute(asking());

      const outcome = await answer({ answers });

      expect(outcome.kind).toBe('handedOver');
      expect(harness.broadcaster.last('permission.handedOver')).toMatchObject({
        reason: 'invalidAnswer',
      });
      expect(harness.events.requestIds).toEqual([]);
    });

    it('approves a plan and puts the session in its next mode; refuses one with the reason — S-21', async () => {
      await harness.request.execute(proposing());
      await harness.answerAsWorkflow.execute({
        requestId: 'request-1',
        answerer: ANSWERER,
        decision: 'allow',
        thenMode: 'acceptEdits',
      });
      expect(harness.modes.set_).toEqual([
        { sessionId: expect.any(String), mode: 'acceptEdits', userId: PERMISSION_OWNER.value },
      ]);

      await harness.request.execute({ ...proposing(), requestId: 'request-2' });
      await harness.answerAsWorkflow.execute({
        requestId: 'request-2',
        answerer: ANSWERER,
        decision: 'deny',
        reason: 'the plan skips the tests',
      });
      expect(harness.broadcaster.last('permission.resolved')).toMatchObject({
        requestId: 'request-2',
        decision: 'deny',
        via: 'workflow',
      });
      expect(harness.registry.find('request-2')?.resolution?.reason).toBe(
        'the plan skips the tests',
      );
      expect(harness.modes.set_).toHaveLength(1);
    });

    it('goes on in `ask` when the plan says no mode', async () => {
      await harness.request.execute(proposing());

      await harness.answerAsWorkflow.execute({
        requestId: 'request-1',
        answerer: ANSWERER,
        decision: 'allow',
      });

      expect(harness.modes.set_.map((entry) => entry.mode)).toEqual(['ask']);
    });

    it('refuses a plan refused without a reason — S-22', async () => {
      await harness.request.execute(proposing());

      await expect(
        harness.answerAsWorkflow.execute({
          requestId: 'request-1',
          answerer: ANSWERER,
          decision: 'deny',
          reason: ' ',
        }),
      ).rejects.toThrow(PermissionReasonRequiredError);
      expect(harness.registry.find('request-1')?.isPending).toBe(true);
    });

    it('hands a plan to the person rather than go on in Permitir tudo — S-23', async () => {
      await harness.request.execute(proposing());

      const outcome = await harness.answerAsWorkflow.execute({
        requestId: 'request-1',
        answerer: ANSWERER,
        decision: 'allow',
        thenMode: 'allowAll',
      });

      expect(outcome.kind).toBe('handedOver');
      expect(harness.modes.set_).toEqual([]);
      expect(harness.registry.find('request-1')?.isPending).toBe(true);
    });

    it('is a no-op after the person answered first — S-24', async () => {
      await harness.request.execute(asking());
      await harness.resolve.execute({
        requestId: 'request-1',
        decision: 'allow',
        reason: null,
        scope: 'once',
        userId: PERMISSION_OWNER,
        resolvedFrom: 'web',
        watchesSession: () => true,
        answers: [
          { questionId: 'q1', selected: ['npm'], other: null },
          { questionId: 'q2', selected: ['Tests'], other: null },
        ],
      } as never);

      const outcome = await answer();

      expect(outcome.kind).toBe('answeredBefore');
      expect(harness.events.requestIds).toEqual(['request-1']);
      expect(
        harness.broadcaster.types.filter((type) => type === 'permission.resolved'),
      ).toHaveLength(1);
    });

    it('lets only one of two answers at once settle it — S-25', async () => {
      await harness.request.execute(asking());

      const [first, second] = await Promise.all([answer(), answer()]);

      expect([first.kind, second.kind].sort()).toEqual(['answered', 'answeredBefore']);
      expect(harness.events.requestIds).toEqual(['request-1']);
    });

    it('refuses the answer of a workflow that did not take the request — S-26', async () => {
      await harness.request.execute(asking());

      await expect(answer({ answerer: { ...ANSWERER, workflowId: 'other' } })).rejects.toThrow(
        PermissionNotClaimedError,
      );
      await expect(answer({ requestId: 'unknown' })).rejects.toThrow(PermissionNotClaimedError);
    });

    it('refuses an answer that comes after the hand-over — S-84', async () => {
      await harness.request.execute(asking());
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'unsure',
        recommendation: null,
      });

      await expect(answer()).rejects.toThrow(PermissionNotClaimedError);
    });

    it('settles once when the same answer arrives twice — S-27', async () => {
      await harness.request.execute(asking());

      await answer();
      const again = await answer();

      expect(again.kind).toBe('answeredBefore');
      expect(harness.events.requestIds).toEqual(['request-1']);
    });
  });

  describe('handing back to the person — B-07', () => {
    const recommending = (
      overrides: Partial<PermissionRecommendation> = {},
    ): PermissionRecommendation => ({
      answers: ANSWERS,
      why: 'the lockfile is pnpm',
      confidence: 'low',
      ...overrides,
    });

    beforeEach(async () => {
      harness.responder.claims(ANSWERER, 180_000);
      await harness.request.execute(asking());
      harness.clock.advance(5_000);
    });

    it('hands back with the recommendation, the push and the person`s deadline — S-28', async () => {
      const done = await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'lowConfidence',
        recommendation: recommending(),
      });

      expect(done).toBe(true);
      expect(harness.broadcaster.last('permission.handedOver')).toEqual({
        requestId: 'request-1',
        reason: 'lowConfidence',
        expiresAt: new Date(
          PERMISSION_NOW.getTime() + 5_000 + TEST_PERMISSION_SETTINGS.questionTimeoutMs,
        ).toISOString(),
        recommendation: {
          answers: [
            { questionId: 'q1', selected: ['pnpm'] },
            { questionId: 'q2', selected: ['Lint'] },
          ],
          why: 'the lockfile is pnpm',
          confidence: 'low',
        },
      });
      expect(harness.events.asked.map((event) => event.handedOver)).toEqual([true]);
      expect(harness.registry.find('request-1')?.handledBy).toBeNull();
    });

    it.each([
      'unsure',
      'lowConfidence',
      'invalidAnswer',
      'invalidOutput',
      'timeout',
      'failed',
    ] as const)('carries the closed code %s — S-29', async (reason) => {
      await harness.handOver.execute({ requestId: 'request-1', reason, recommendation: null });

      expect(harness.broadcaster.last('permission.handedOver')).toMatchObject({ reason });
      expect(harness.events.handedOverEvents.map((event) => event.reason)).toEqual([reason]);
    });

    it('drops a recommendation of a label that is not an option — S-30', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'lowConfidence',
        recommendation: recommending({
          answers: [{ questionId: 'q1', selected: ['yarn'], other: null }, LINT],
        }),
      });

      expect(harness.broadcaster.last('permission.handedOver')).not.toHaveProperty(
        'recommendation',
      );
      expect(harness.droppedRecommendations).toEqual(['request-1']);
    });

    it('drops a plan`s decision recommended for a question, and answers recommended for a plan', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'unsure',
        recommendation: { decision: 'approve', why: null, confidence: 'low' },
      });
      expect(harness.droppedRecommendations).toEqual(['request-1']);
    });

    it('hands back with the reason alone when there is no recommendation — S-31', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'failed',
        recommendation: null,
      });

      const payload = harness.broadcaster.last('permission.handedOver');
      expect(payload).not.toHaveProperty('recommendation');
      expect(payload).toMatchObject({ reason: 'failed' });
    });

    it('does nothing to a request already settled — S-32', async () => {
      await harness.answerAsWorkflow.execute({
        requestId: 'request-1',
        answerer: ANSWERER,
        decision: 'allow',
        answers: ANSWERS,
      });

      const done = await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'timeout',
        recommendation: null,
      });

      expect(done).toBe(false);
      expect(harness.broadcaster.types).not.toContain('permission.handedOver');
      expect(harness.events.askedIds).toEqual([]);
    });

    it('hands back once when asked twice — S-33', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'unsure',
        recommendation: null,
      });
      const again = await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'timeout',
        recommendation: null,
      });

      expect(again).toBe(false);
      expect(
        harness.broadcaster.types.filter((type) => type === 'permission.handedOver'),
      ).toHaveLength(1);
      expect(harness.events.askedIds).toEqual(['request-1']);
    });

    it('hands back nothing it does not know', async () => {
      expect(
        await harness.handOver.execute({
          requestId: 'nope',
          reason: 'unsure',
          recommendation: null,
        }),
      ).toBe(false);
    });

    it('drops answers recommended without any, and keeps the question`s replay saying why — S-38', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'lowConfidence',
        recommendation: { why: null, confidence: 'low' },
      });

      expect(harness.droppedRecommendations).toEqual(['request-1']);
      expect(harness.request.pendingFor(asking().sessionId)).toEqual([
        expect.objectContaining({
          requestId: 'request-1',
          handedOver: { reason: 'lowConfidence' },
        }),
      ]);
    });

    it('replays what it recommended, once handed back', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'lowConfidence',
        recommendation: recommending(),
      });

      const [replayed] = harness.request.pendingFor(asking().sessionId);
      expect(replayed).toMatchObject({
        handedOver: { reason: 'lowConfidence', recommendation: { why: 'the lockfile is pnpm' } },
      });
      expect(replayed).not.toHaveProperty('handledBy');
    });

    it('refuses by the person`s deadline after the hand-over, as for any question — S-34', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'unsure',
        recommendation: null,
      });

      harness.scheduler.fire();
      await settle();

      expect(harness.registry.find('request-1')?.status).toBe('expired');
      expect(harness.broadcaster.last('permission.resolved')).toMatchObject({
        decision: 'deny',
        auto: true,
      });
    });
  });

  describe('a plan handed back', () => {
    beforeEach(async () => {
      harness.responder.claims();
      await harness.request.execute(proposing());
    });

    it('keeps the decision a reviewer recommended, without why', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'lowConfidence',
        recommendation: { decision: 'reject', why: null, confidence: 'low' },
      });

      expect(harness.broadcaster.last('permission.handedOver')).toMatchObject({
        recommendation: { decision: 'reject', confidence: 'low' },
      });
      expect(
        harness.broadcaster.last('permission.handedOver')?.['recommendation'],
      ).not.toHaveProperty('why');
    });

    it('drops answers recommended for a plan', async () => {
      await harness.handOver.execute({
        requestId: 'request-1',
        reason: 'unsure',
        recommendation: { answers: [PNPM], why: null, confidence: 'low' },
      });

      expect(harness.droppedRecommendations).toEqual(['request-1']);
    });
  });

  describe('what nobody took', () => {
    it('is not handed back', async () => {
      await harness.request.execute(asking());

      expect(
        await harness.handOver.execute({
          requestId: 'request-1',
          reason: 'unsure',
          recommendation: null,
        }),
      ).toBe(false);
      expect(harness.broadcaster.types).not.toContain('permission.handedOver');
    });
  });

  describe('a request whose questions cannot be read', () => {
    it('lets what the reading throws reach the caller, never a settlement', async () => {
      harness.responder.claims();
      await harness.request.execute(asking());
      const request = harness.registry.find('request-1');
      const broken = Object.create(request) as typeof request;
      Object.defineProperty(broken, 'interaction', {
        value: { kind: 'question', malformed: false, questions: null },
      });
      harness.registry.add(broken as NonNullable<typeof request>);

      await expect(
        harness.answerAsWorkflow.execute({
          requestId: 'request-1',
          answerer: ANSWERER,
          decision: 'allow',
          answers: ANSWERS,
        }),
      ).rejects.toThrow(TypeError);
    });
  });

  describe('a conflict', () => {
    it('is said once, however often it is reported', async () => {
      harness.responder.conflicts([ANSWERER]);
      await harness.request.execute(asking());
      const request = harness.registry.find('request-1');

      await harness.handOver.conflict(request!, [ANSWERER]);

      expect(
        harness.broadcaster.types.filter((type) => type === 'permission.handedOver'),
      ).toHaveLength(1);
    });
  });

  describe('the responder of an installation with no workflow', () => {
    it('takes nothing, until the workflow module puts its own in the slot', async () => {
      const slot = new QuestionResponders();
      const request = harness.registry.find('request-1');
      await harness.request.execute(asking());
      const asked = harness.registry.find('request-1')!;

      expect(request).toBeNull();
      expect(await NO_QUESTION_RESPONDER.claim(asked)).toEqual({ kind: 'none' });
      expect(await slot.claim(asked)).toEqual({ kind: 'none' });
      slot.use(harness.responder);
      harness.responder.claims();
      expect(await slot.claim(asked)).toMatchObject({ kind: 'claimed' });
    });
  });
});
