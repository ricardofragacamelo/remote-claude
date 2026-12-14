import { describe, expect, it } from 'vitest';

import { triggerFactOf, triggerMatches } from '@application/workflow';
import type { TriggerFact } from '@application/workflow';
import type { SessionFact, SessionFactSubject } from '@application/shared';
import { Re2PatternMatcher } from '@adapter/outbound/workflow/re2-pattern-matcher';
import { WORKFLOW_NOW, WORKFLOW_OWNER } from '../../../support/builders/workflow.builder';
import { triggered, triggerHarness } from '../../../support/workflow/trigger-harness';
import { definitionOf } from '../../../support/workflow/workflows';

const matcher = new Re2PatternMatcher();

const subject = (overrides: Partial<SessionFactSubject> = {}): SessionFactSubject => ({
  id: 's1',
  userId: WORKFLOW_OWNER,
  workspace: '/home/someone/projects/app/web',
  engine: 'claude',
  conversation: null,
  origin: 'human',
  workflowRunId: null,
  item: null,
  depth: 0,
  ...overrides,
});

function turn(lastMessage: string, session = subject(), eventId = 'e1'): TriggerFact {
  return triggerFactOf({
    name: 'session.turnCompleted',
    eventId,
    at: WORKFLOW_NOW,
    session,
    turn: {
      turnId: 't',
      outcome: 'completed',
      costUsd: null,
      durationMs: 1,
      structured: null,
      outputInvalid: false,
    },
    lastMessage,
  });
}

const REVIEW = triggered(
  'trigger:\n  on: session.turnCompleted\n  where: { workspace: ~/projects/app, lastMessage: { contains: "concluída" } }',
);

describe('a fact, as a trigger reads it — plan 32, B-17', () => {
  it('carries the session, the turn, the reason, the questions, the plan and the tool', () => {
    const at = WORKFLOW_NOW;
    const facts: SessionFact[] = [
      { name: 'session.started', eventId: 'a', at, session: subject() },
      { name: 'session.closed', eventId: 'b', at, session: subject(), reason: 'completed' },
      {
        name: 'session.questionAsked',
        eventId: 'c',
        at,
        session: subject(),
        requestId: 'r1',
        interaction: { questions: [{ header: 'H' }] },
      },
      {
        name: 'session.questionAsked',
        eventId: 'c2',
        at,
        session: subject(),
        requestId: 'r1',
        interaction: {},
      },
      {
        name: 'session.planProposed',
        eventId: 'd',
        at,
        session: subject(),
        requestId: 'r2',
        interaction: { kind: 'plan', markdown: 'p' },
      },
      {
        name: 'session.planProposed',
        eventId: 'd2',
        at,
        session: subject(),
        requestId: 'r2',
        interaction: {},
      },
      {
        name: 'tool.completed',
        eventId: 'e',
        at,
        session: subject({ depth: 2 }),
        tool: { toolUseId: 't', kind: 'shell', status: 'failed' },
      },
    ];

    expect(facts.map(triggerFactOf).map((fact) => [fact.on, fact.depth, fact.data])).toEqual([
      ['session.started', 0, { session: subject() }],
      ['session.closed', 0, { session: subject(), reason: 'completed' }],
      [
        'session.questionAsked',
        0,
        {
          session: subject(),
          requestId: 'r1',
          questions: [{ header: 'H' }],
          interaction: { questions: [{ header: 'H' }] },
        },
      ],
      [
        'session.questionAsked',
        0,
        { session: subject(), requestId: 'r1', questions: [], interaction: {} },
      ],
      [
        'session.planProposed',
        0,
        {
          session: subject(),
          requestId: 'r2',
          plan: 'p',
          interaction: { kind: 'plan', markdown: 'p' },
        },
      ],
      [
        'session.planProposed',
        0,
        { session: subject(), requestId: 'r2', plan: null, interaction: {} },
      ],
      [
        'tool.completed',
        2,
        {
          session: subject({ depth: 2 }),
          tool: { toolUseId: 't', kind: 'shell', status: 'failed' },
          kind: 'shell',
          status: 'failed',
        },
      ],
    ]);
  });
});

describe('whether a trigger reacts — plan 32, B-17', () => {
  const review = definitionOf(REVIEW).definition.trigger;

  it('matches the folder and its subfolders, and only with the text — S-74', () => {
    expect(triggerMatches(review, turn('implementação concluída'), matcher).matches).toBe(true);
    expect(triggerMatches(review, turn('ainda não'), matcher).matches).toBe(false);
    expect(
      triggerMatches(
        review,
        turn('concluída', subject({ workspace: '/home/someone/projects/application' })),
        matcher,
      ).matches,
    ).toBe(false);
    expect(
      triggerMatches(
        review,
        turn('concluída', subject({ workspace: '/home/someone/projects/app' })),
        matcher,
      ).matches,
    ).toBe(true);
    expect(
      triggerMatches(review, { ...turn('concluída'), on: 'session.closed' }, matcher).matches,
    ).toBe(false);
  });

  it('reacts to a session a workflow opened unless it asks only for people — D-16, S-84', () => {
    const byRun = turn('concluída', subject({ origin: 'workflow', depth: 1 }));
    const human = definitionOf(
      triggered('trigger:\n  on: session.turnCompleted\n  where: { session.origin: human }'),
    ).definition.trigger;
    const runs = definitionOf(
      triggered('trigger:\n  on: session.turnCompleted\n  where: { session.origin: workflow }'),
    ).definition.trigger;

    expect(triggerMatches(review, byRun, matcher).matches).toBe(true);
    expect(triggerMatches(human, byRun, matcher).matches).toBe(false);
    expect(triggerMatches(runs, byRun, matcher).matches).toBe(true);
    expect(triggerMatches(runs, turn('x'), matcher).matches).toBe(false);
  });

  it('never reacts to a session of the workflow assistant, whatever it asks — plan 38, S-13', () => {
    const assistant = subject({ origin: 'builder' });
    const anyone = definitionOf(
      triggered('trigger:\n  on: session.turnCompleted\n  where: { session.origin: any }'),
    ).definition.trigger;
    const bare = definitionOf(triggered('trigger:\n  on: session.turnCompleted')).definition
      .trigger;

    expect(triggerMatches(review, turn('concluída', assistant), matcher).matches).toBe(false);
    expect(triggerMatches(anyone, turn('x', assistant), matcher).matches).toBe(false);
    expect(triggerMatches(bare, turn('x', assistant), matcher).matches).toBe(false);
    expect(triggerMatches(bare, turn('x'), matcher).matches).toBe(true);
  });

  it('matches the kind of a tool, and says why a comparison could not be made', () => {
    const shell = definitionOf(
      triggered(
        'trigger:\n  on: tool.completed\n  where: { kind: shell, status: { lessThan: 3 } }',
      ),
    ).definition.trigger;
    const fact = triggerFactOf({
      name: 'tool.completed',
      eventId: 'x',
      at: WORKFLOW_NOW,
      session: subject(),
      tool: { toolUseId: 't', kind: 'shell', status: 'failed' },
    });

    expect(triggerMatches(shell, fact, matcher)).toEqual({
      matches: false,
      notes: [{ path: 'status', operator: 'lessThan', reason: 'typeMismatch' }],
    });
    expect(
      triggerMatches(shell, { ...fact, data: { ...fact.data, kind: 'file.edit' } }, matcher)
        .matches,
    ).toBe(false);
  });
});

describe('the index of the workflows that are on — plan 32, B-17', () => {
  it('leaves out an inactive workflow and an invalid active version — S-75', async () => {
    const { index, definitions, workflows } = triggerHarness();
    await definitions.create(WORKFLOW_OWNER, REVIEW);
    const on = await triggerHarness().active(REVIEW);
    await index.load();

    expect(index.entriesFor('session.turnCompleted')).toEqual([]);
    expect(index.entry(on)).toBeNull();

    const harness = triggerHarness();
    const id = await harness.active(REVIEW);
    const entry = harness.workflows.entries.get(id);
    if (entry !== undefined) {
      entry.versions = entry.versions.map((version) => ({ ...version, valid: false }));
    }
    await harness.index.load();
    expect(harness.index.entry(id)).toBeNull();
    expect(workflows.entries.size).toBe(1);
  });

  it('follows activation, deactivation, deletion and another version with no restart — S-76', async () => {
    const harness = triggerHarness();
    const id = await harness.active(REVIEW);
    expect(harness.index.entry(id)?.version).toBe(1);

    await harness.definitions.deactivate(id, WORKFLOW_OWNER);
    expect(harness.index.entry(id)).toBeNull();

    const saved = await harness.definitions.save(
      id,
      WORKFLOW_OWNER,
      REVIEW.replace('name: W', 'name: W2'),
      1,
    );
    await harness.definitions.activate(id, WORKFLOW_OWNER, 2, saved.workflow.latest.contentHash);
    expect(harness.index.entry(id)).toMatchObject({ version: 2, name: 'W2' });

    await harness.definitions.remove(id, WORKFLOW_OWNER);
    expect(harness.index.entriesFor('session.turnCompleted')).toEqual([]);
  });
});
