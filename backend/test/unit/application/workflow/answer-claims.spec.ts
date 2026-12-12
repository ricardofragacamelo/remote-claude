import { describe, expect, it } from 'vitest';

import { AnswerClaims, AnswerConflicts } from '@application/workflow';
import type {
  AdmissionOutcome,
  IndexedWorkflow,
  TriggerFact,
  TriggerIndex,
  WorkflowAdmission,
  WorkflowRepository,
} from '@application/workflow';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { definitionOf, workflowText } from '../../../support/workflow/workflows';

const ON_QUESTION = 'trigger: { on: session.questionAsked }';

/** A workflow that is on, as the index holds it. */
function indexed(
  workflowId: string,
  body: string,
  head = ON_QUESTION,
  userId = 'auth|owner',
): IndexedWorkflow {
  return {
    workflowId,
    userId,
    name: workflowId.toUpperCase(),
    versionId: `${workflowId}-v1`,
    version: 1,
    definition: definitionOf(workflowText(body, head)).definition,
  };
}

const ANSWERS = 'steps:\n  answer: { action: question.answer, answers: { Packages: pnpm } }';
const NOTIFIES = 'steps:\n  tell: { action: notify, message: m }';

/** A question of the owner's session, in /srv/app, by a person. */
function asked(overrides: Partial<TriggerFact> = {}, origin = 'human'): TriggerFact {
  return {
    on: 'session.questionAsked',
    eventId: 'answer:req-1',
    userId: 'auth|owner',
    depth: 0,
    data: {
      session: { workspace: '/srv/app', origin },
      requestId: 'req-1',
      questions: [{ header: 'Packages' }],
    },
    ...overrides,
  };
}

function claimsOf(
  entries: readonly IndexedWorkflow[],
  admitted: AdmissionOutcome = { kind: 'created', runId: 'run-1' },
  paused = false,
): { claims: AnswerClaims; admits: string[]; observed: string[] } {
  const admits: string[] = [];
  const observed: string[] = [];
  const index = {
    entriesFor: (on: string) => entries.filter((entry) => entry.definition.trigger.on === on),
  } as unknown as TriggerIndex;
  const admission = {
    admit: (entry: IndexedWorkflow) => {
      admits.push(entry.workflowId);
      return Promise.resolve(admitted);
    },
  } as unknown as WorkflowAdmission;
  const workflows = { paused: () => Promise.resolve(paused) } as unknown as WorkflowRepository;
  return {
    admits,
    observed,
    claims: new AnswerClaims(
      index,
      admission,
      workflows,
      new Re2PatternMatcher(),
      new AnswerConflicts(),
      (workflowId, _requestId, reason) => {
        observed.push(`${workflowId}:${reason}`);
      },
    ),
  };
}

describe('which workflow takes a question — plan 35, B-10', () => {
  it('lets the one workflow that answers take it, with its run and its step — S-51', async () => {
    const { claims, admits } = claimsOf([indexed('w', ANSWERS), indexed('n', NOTIFIES)]);

    expect(await claims.claim('req-1', asked())).toEqual({
      kind: 'claimed',
      workflowId: 'w',
      workflowName: 'W',
      runId: 'run-1',
      step: 'answer',
      respondWithinMs: 180_000,
    });
    expect(admits).toEqual(['w']);
  });

  it('lets nobody take what the `where` does not match — S-52', async () => {
    const elsewhere = indexed(
      'w',
      ANSWERS,
      'trigger:\n  on: session.questionAsked\n  where: { workspace: /srv/other }',
    );
    const { claims, admits } = claimsOf([elsewhere]);

    expect(await claims.claim('req-1', asked())).toEqual({ kind: 'none', reason: 'noWorkflow' });
    expect(admits).toEqual([]);
  });

  it('lets nobody take another owner`s question — S-12', async () => {
    const { claims } = claimsOf([indexed('w', ANSWERS, ON_QUESTION, 'auth|other')]);

    expect((await claims.claim('req-1', asked())).kind).toBe('none');
  });

  it('marks two workflows that want it, and creates nothing — S-53', async () => {
    const { claims, admits } = claimsOf([indexed('a', ANSWERS), indexed('b', ANSWERS)]);

    const claim = await claims.claim('req-1', asked());

    expect(claim).toEqual({
      kind: 'conflict',
      workflows: [
        { workflowId: 'a', workflowName: 'A' },
        { workflowId: 'b', workflowName: 'B' },
      ],
    });
    expect(admits).toEqual([]);
    expect(claims.conflicts.of('a')).toEqual([{ workflowId: 'b', workflowName: 'B' }]);
    expect(claims.conflicts.of('c')).toEqual([]);
  });

  it.each([
    ['held by the switch', true, { kind: 'created', runId: 'r' } as AdmissionOutcome, 'paused'],
    [
      'past its rate',
      false,
      { kind: 'discarded', reason: 'rate', limit: 1 } as AdmissionOutcome,
      'rate',
    ],
    ['held, its switch looked at already', false, { kind: 'held' } as AdmissionOutcome, 'held'],
  ])('does not take it %s, and says why — S-54', async (_case, paused, admitted, reason) => {
    const { claims, observed } = claimsOf([indexed('w', ANSWERS)], admitted, paused);

    expect(await claims.claim('req-1', asked())).toEqual({ kind: 'none', reason });
    expect(observed).toEqual([`w:${reason}`]);
  });

  it('respects the origin the `where` names — S-55', async () => {
    const human = indexed(
      'w',
      ANSWERS,
      'trigger:\n  on: session.questionAsked\n  where: { session.origin: human }',
    );
    const { claims } = claimsOf([human]);

    expect((await claims.claim('req-1', asked({}, 'workflow'))).kind).toBe('none');
    expect((await claims.claim('req-1', asked({}, 'human'))).kind).toBe('claimed');
  });

  it('clears a conflict once the workflow answers alone again', async () => {
    const conflicts = new AnswerConflicts();
    conflicts.mark([
      { workflowId: 'a', workflowName: 'A' },
      { workflowId: 'b', workflowName: 'B' },
    ]);

    conflicts.clear('a');

    expect(conflicts.of('a')).toEqual([]);
    expect(conflicts.of('b')).toHaveLength(1);
  });
});
