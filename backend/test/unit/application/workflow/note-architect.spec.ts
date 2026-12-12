import { describe, expect, it } from 'vitest';

import { NoteArchitect, PROFILE_ROLES, noteDialect, notePrompt } from '@application/workflow';
import type { ActionOutcome, Consulting, PendingInteraction } from '@application/workflow';
import { jsonSchemaOf } from '@domain/workflow';
import type { HandoffQuestion } from '@domain/workflow';
import { FakeWorkflowSessions } from '../../../support/workflow/actions-harness';
import { context } from '../../../support/workflow/action-context';

const QUESTION: HandoffQuestion = {
  question: 'Where does the store live?',
  options: [
    { label: 'home', description: null },
    { label: 'project', description: null },
  ],
  recommended: 'project',
  why: 'the spec keeps everything local',
};

const BATCH = {
  output: {
    handoff: {
      status: 'done',
      summary: 's',
      filesChanged: [],
      decisionsTaken: ['earlier'],
      remaining: [],
      openIssues: [],
      needsDecision: [QUESTION],
    },
  },
  session: { id: 'S-batch', conversation: null, title: null, workspace: '/w' },
};

const ASKED: PendingInteraction = {
  requestId: 'note:run-1:1',
  kind: 'question',
  fromNote: true,
  blocksRun: false,
  questions: [
    {
      prompt: QUESTION.question,
      multiSelect: false,
      options: ['home', 'project'],
      recommended: 'project',
      why: QUESTION.why,
    },
  ],
};

const consulting: Consulting = { ...BATCH, asked: ASKED, architect: 'S1' };

const turn = (structured: unknown, outcome = 'completed') => ({
  kind: 'turn' as const,
  reference: 'S1',
  data: { outcome, structured },
});

describe('the architect of a note`s open decisions — plan 35, B-19', () => {
  it('reads the questions as data, held to their labels or unsure', async () => {
    const sessions = new FakeWorkflowSessions();
    const architect = new NoteArchitect(sessions);

    const outcome = await architect.consult(context({}), BATCH, ASKED);

    expect(outcome).toMatchObject({
      kind: 'waiting',
      wait: { kind: 'turn' },
      output: { consulting: { architect: 'S1', session: { id: 'S-batch' } } },
    });
    expect(sessions.opened[0]).toMatchObject({ permissions: 'read-only', workspace: '/w' });
    expect(sessions.prompts[0]?.text.startsWith(PROFILE_ROLES.architect)).toBe(true);
    expect(jsonSchemaOf(noteDialect([QUESTION]))).toMatchObject({
      properties: { q1: { enum: ['home', 'project', 'unsure'] } },
    });
    expect(notePrompt('role', [QUESTION])).toContain(
      '<<<\nWhere does the store live?\n- home\n- project\n>>>',
    );
  });

  it('asks nothing of a note with no question, or a batch with no folder', async () => {
    const architect = new NoteArchitect(new FakeWorkflowSessions());

    expect(await architect.consult(context({}), { ...BATCH, session: null }, ASKED)).toBeNull();
    expect(
      await architect.consult(
        context({}),
        {
          output: { handoff: { ...BATCH.output.handoff, needsDecision: [] } },
          session: BATCH.session,
        },
        ASKED,
      ),
    ).toBeNull();
  });

  it('settles what it confirms: the decision joins decisionsTaken and the batch goes on — S-96', async () => {
    const sessions = new FakeWorkflowSessions();
    const parked: PendingInteraction[] = [];

    const outcome = await new NoteArchitect(sessions).concluded(
      context({}),
      consulting,
      turn({ q1: 'project', why: 'local', confidence: 'high' }),
      (asked) => {
        parked.push(asked);
        return Promise.resolve({ kind: 'succeeded', output: null } as ActionOutcome);
      },
    );

    expect(parked).toEqual([]);
    expect(sessions.closed).toEqual(['S1', 'S-batch']);
    expect(outcome).toMatchObject({
      kind: 'succeeded',
      session: { id: 'S-batch' },
      output: {
        handoff: {
          needsDecision: [],
          decisionsTaken: [
            'earlier',
            'Where does the store live? → project (confirmed by the architect: local)',
          ],
        },
      },
    });
  });

  it.each([
    [
      'another option',
      { q1: 'home', why: 'shared', confidence: 'high' },
      'The architect chose home — shared.',
    ],
    [
      'unsure',
      { q1: 'unsure', why: 'no spec', confidence: 'low' },
      'The architect chose unsure — no spec.',
    ],
    ['an output out of its schema', { q1: 'cloud' }, 'The architect did not choose.'],
  ])(
    'leaves it to the person, both advices side by side, on %s — S-97',
    async (_case, structured, said) => {
      const parked: PendingInteraction[] = [];

      await new NoteArchitect(new FakeWorkflowSessions()).concluded(
        context({}),
        consulting,
        turn(structured),
        (asked) => {
          parked.push(asked);
          return Promise.resolve({ kind: 'succeeded', output: null } as ActionOutcome);
        },
      );

      expect(parked[0]).toMatchObject({ blocksRun: true, questions: [{ recommended: 'project' }] });
      expect(parked[0]?.questions?.[0]?.why).toBe(`${QUESTION.why} ${said}`);
    },
  );

  it('leaves it to the person when the architect`s turn did not end well', async () => {
    const parked: PendingInteraction[] = [];

    await new NoteArchitect(new FakeWorkflowSessions()).concluded(
      context({}),
      consulting,
      turn(null, 'failed'),
      (asked) => {
        parked.push(asked);
        return Promise.resolve({ kind: 'succeeded', output: null } as ActionOutcome);
      },
    );

    expect(parked).toHaveLength(1);
  });
  /** What the person is left with, when the architect does not settle [at]. */
  async function parkedBy(at: Consulting, structured: unknown) {
    const parked: PendingInteraction[] = [];
    const sessions = new FakeWorkflowSessions();
    const outcome = await new NoteArchitect(sessions).concluded(
      context({}),
      at,
      turn(structured),
      (asked) => {
        parked.push(asked);
        return Promise.resolve({ kind: 'succeeded', output: null } as ActionOutcome);
      },
    );
    return { parked, sessions, outcome };
  }

  it('asks nothing of a batch that left no note', async () => {
    const architect = new NoteArchitect(new FakeWorkflowSessions());

    expect(
      await architect.consult(context({}), { output: null, session: BATCH.session }, ASKED),
    ).toBeNull();
    expect(
      await architect.consult(
        context({}),
        { output: { handoff: 'none' }, session: BATCH.session },
        ASKED,
      ),
    ).toBeNull();
  });

  it('leaves to the person a decision the session recommended nothing for, whatever the architect chose', async () => {
    const unrecommended = {
      ...consulting,
      output: {
        handoff: { ...BATCH.output.handoff, needsDecision: [{ ...QUESTION, recommended: null }] },
      },
    };

    const { parked } = await parkedBy(unrecommended, {
      q1: 'project',
      why: '',
      confidence: 'high',
    });

    expect(parked[0]?.questions?.[0]?.why).toBe(`${QUESTION.why} The architect chose project.`);
  });

  it('confirms with no why, and keeps the batch`s session when the step says so, or when it has none', async () => {
    const said = { q1: 'project', why: '', confidence: 'high' };
    const kept = await new NoteArchitect(new FakeWorkflowSessions()).concluded(
      context({ closeAfter: false }),
      consulting,
      turn(said),
      () => Promise.reject(new Error('never parked')),
    );
    const { sessions, outcome } = await parkedBy({ ...consulting, session: null }, said);

    expect(kept).toMatchObject({
      output: {
        handoff: {
          decisionsTaken: [
            'earlier',
            'Where does the store live? → project (confirmed by the architect)',
          ],
        },
      },
    });
    expect(sessions.closed).toEqual(['S1']);
    expect(outcome).toMatchObject({ kind: 'succeeded', session: null });
  });
});
