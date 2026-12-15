import { beforeEach, describe, expect, it } from 'vitest';

import {
  BUILDER_MAX_ROUNDS,
  BuilderConversations,
  BuilderFactsReader,
  endedReasonOf,
  MAX_TURNS,
  REPLY_CUT,
  REPLY_MAX,
  WorkflowActionCatalogue,
  WorkflowBuilder,
  WorkflowDrawings,
} from '@application/workflow';
import type {
  BuilderModel,
  BuilderObserver,
  BuilderSessionOpening,
  BuilderSessions,
  Conversation,
  WorkflowTrailEntry,
} from '@application/workflow';
import { AjvWorkflowSchema } from '@adapter/outbound/workflow/ajv-workflow.schema';
import { WorkflowNotFoundError } from '@domain/workflow';
import { FixedClock } from '../../../../support/fakes/fixed-clock';
import { SequentialIds } from '../../../../support/fakes/sequential-ids';
import { graphInstallation, graphTools } from '../../../../support/workflow/graph-tools';

const VALID = `format: remote-claude/workflow@1
name: "Notify"
trigger: { on: manual }
steps:
  hello:
    action: notify
    message: "hi"
`;
const BROKEN = `format: remote-claude/workflow@1
name: "Notify"
trigger: { on: manual }
steps:
  hello:
    action: notify
`;

/** A session that records what it was sent, and refuses when told to. */
class FakeSessions implements BuilderSessions {
  readonly opened: BuilderSessionOpening[] = [];
  readonly prompts: string[] = [];
  readonly gestures: string[] = [];
  refuseOpen: Error | null = null;
  refusePrompt: Error | null = null;
  refuseClose: Error | null = null;

  open(opening: BuilderSessionOpening) {
    if (this.refuseOpen !== null) {
      return Promise.reject(this.refuseOpen);
    }
    this.opened.push(opening);
    return Promise.resolve({ sessionId: `s${String(this.opened.length)}` });
  }

  prompt(_sessionId: string, _userId: string, text: string) {
    if (this.refusePrompt !== null) {
      return Promise.reject(this.refusePrompt);
    }
    this.prompts.push(text);
    return Promise.resolve();
  }

  interrupt(sessionId: string) {
    this.gestures.push(`interrupt ${sessionId}`);
    return Promise.resolve();
  }

  close(sessionId: string) {
    this.gestures.push(`close ${sessionId}`);
    return this.refuseClose === null ? Promise.resolve() : Promise.reject(this.refuseClose);
  }
}

const OWNER = 'auth|owner';

describe('the conversations with the workflow assistant — plan 38, F2', () => {
  let sessions: FakeSessions;
  let models: readonly BuilderModel[] | null;
  let trail: WorkflowTrailEntry[];
  let moves: string[];
  let ignored: string[];
  let builder: WorkflowBuilder;
  let conversations: BuilderConversations;

  beforeEach(() => {
    sessions = new FakeSessions();
    models = [{ value: 'big', displayName: 'Big' }];
    trail = [];
    moves = [];
    ignored = [];
    conversations = new BuilderConversations();
    const shapes = graphInstallation(['session.start', 'notify']);
    const { validator, graphs } = graphTools({ shapes });
    const modelSource = { list: () => Promise.resolve(models) };
    const observer: BuilderObserver = {
      changed: (conversation, from) =>
        moves.push(`${from}>${conversation.state}:${String(conversation.round)}`),
      ignored: (_, gesture) => ignored.push(gesture),
    };
    const schema = new AjvWorkflowSchema();
    builder = new WorkflowBuilder(
      {
        read: (workflowId, userId) =>
          workflowId === 'W1' && userId === OWNER
            ? Promise.resolve({ name: 'Review' })
            : Promise.reject(new WorkflowNotFoundError(workflowId)),
      },
      sessions,
      modelSource,
      new BuilderFactsReader(schema, new WorkflowActionCatalogue(schema, shapes), modelSource),
      validator,
      new WorkflowDrawings(validator, graphs),
      conversations,
      { record: (entry) => Promise.resolve(void trail.push(entry)) },
      observer,
      new SequentialIds('C'),
      new FixedClock(new Date('2026-12-14T10:00:00Z')),
    );
  });

  const open = (overrides: Partial<Parameters<WorkflowBuilder['open']>[0]> = {}) =>
    builder.open({
      userId: OWNER,
      workflowId: 'W1',
      workspace: '/home/someone/app',
      model: null,
      locale: 'pt-BR',
      ...overrides,
    });

  const answer = (
    conversation: Conversation,
    structured: Record<string, unknown> | null,
    extra = {},
  ) =>
    builder.turnEnded({
      sessionId: conversation.sessionId,
      outcome: 'completed',
      structured,
      outputInvalid: false,
      ...extra,
    });

  describe('opening — B-08', () => {
    it('opens the session of the assistant and an idle, empty conversation — S-32', async () => {
      const conversation = await open({ model: 'big' });

      expect(sessions.opened).toEqual([
        expect.objectContaining({
          userId: OWNER,
          workflowId: 'W1',
          workspace: '/home/someone/app',
          model: 'big',
          outputSchema: expect.objectContaining({ required: ['reply', 'yaml'] }),
        }),
      ]);
      expect(conversation).toMatchObject({ state: 'idle', round: 0, turns: [], sessionId: 's1' });
      expect(builder.read(conversation.id, OWNER)).toBe(conversation);
    });

    it('refuses a workflow that is not the person’s, opening nothing — S-33', async () => {
      await expect(open({ workflowId: 'W2' })).rejects.toThrow(WorkflowNotFoundError);
      await expect(open({ userId: 'auth|other' })).rejects.toThrow(WorkflowNotFoundError);
      expect(sessions.opened).toEqual([]);
    });

    it('refuses a model the engine does not list, and takes any when it lists none — S-20', async () => {
      await expect(open({ model: 'unknown' })).rejects.toMatchObject({
        code: 'MODEL_NOT_AVAILABLE',
      });
      models = null;
      await expect(open({ model: 'unknown' })).resolves.toBeDefined();
    });

    it('lets the refusals of the session through — S-18, S-19, S-21', async () => {
      sessions.refuseOpen = Object.assign(new Error('full'), { code: 'SESSION_LIMIT_REACHED' });

      await expect(open()).rejects.toMatchObject({ code: 'SESSION_LIMIT_REACHED' });
      expect(conversations.size).toBe(0);
    });
  });

  describe('a request and its answer — B-08, B-09', () => {
    it('sends the request and the whole context, and thinks — S-34, S-50', async () => {
      const conversation = await open();
      const after = await builder.turn(conversation.id, OWNER, { prompt: 'a notice', yaml: '' });

      expect(after.state).toBe('thinking');
      expect(after.turns).toEqual([
        expect.objectContaining({ prompt: 'a notice', status: 'pending', reply: null }),
      ]);
      expect(sessions.prompts[0]).toContain('# The workflow@1 language');
      expect(sessions.prompts[0]).toContain('in Brazilian Portuguese');
      expect(sessions.prompts[0]?.endsWith('<<<REQUEST\na notice\nREQUEST>>>')).toBe(true);
    });

    it('keeps a valid text as a proposal with its graph, and is ready — S-35', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, { reply: 'Here.', yaml: VALID });

      expect(conversation.state).toBe('ready');
      expect(conversation.turns[0]).toMatchObject({
        status: 'answered',
        reply: 'Here.',
        proposal: { yaml: VALID, valid: true, errors: [], rounds: 0 },
        sent: 1,
      });
      expect(conversation.turns[0]?.proposal?.graph).not.toBeNull();
      expect(trail.map((entry) => entry.kind)).toEqual([
        'workflow.builderOpened',
        'workflow.builderProposed',
      ]);
    });

    it('keeps a reply with no text as a reply only — S-36', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'what can it do?', yaml: '' });
      await answer(conversation, { reply: 'It can notify.', yaml: null });

      expect(conversation.turns[0]).toMatchObject({
        status: 'answered',
        reply: 'It can notify.',
        proposal: null,
      });
    });

    it('fails a turn whose output does not match, and takes another request — S-40', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, null, { outputInvalid: true });

      expect(conversation.turns[0]).toMatchObject({
        status: 'failed',
        failure: {
          code: 'WORKFLOW_BUILDER_OUTPUT_INVALID',
          messageKey: 'workflow.error.builderOutputInvalid',
        },
      });
      expect(conversation.state).toBe('ready');
      await builder.turn(conversation.id, OWNER, { prompt: 'gave up', yaml: '' });
      await answer(conversation, null, { outputInvalid: true, outcome: 'failed' });
      expect(conversation.turns[1]?.failure?.code).toBe('WORKFLOW_BUILDER_OUTPUT_INVALID');
      conversation.turns.splice(1, 1);
      await builder.turn(conversation.id, OWNER, { prompt: 'again', yaml: '' });
      await answer(conversation, { reply: 42, yaml: null });
      await builder.turn(conversation.id, OWNER, { prompt: 'and again', yaml: '' });
      await answer(conversation, { reply: 'r', yaml: 7 });
      expect(conversation.turns.map((turn) => turn.status)).toEqual(['failed', 'failed', 'failed']);
    });

    it('cuts a long reply and keeps the proposal — S-41', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, { reply: 'r'.repeat(REPLY_MAX + 10), yaml: VALID });

      expect(conversation.turns[0]?.reply).toBe(`${'r'.repeat(REPLY_MAX)}${REPLY_CUT}`);
      expect(conversation.turns[0]?.proposal?.valid).toBe(true);
    });

    it('fails a turn the engine did not complete, with the outcome — S-60', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, null, { outcome: 'limitReached' });

      expect(conversation.turns[0]?.failure).toEqual({
        code: 'AGENT_UNAVAILABLE',
        messageKey: 'workflow.builder.limitReached',
        params: {},
      });
      await builder.turn(conversation.id, OWNER, { prompt: 'q', yaml: '' });
      await answer(conversation, null, { outcome: 'failed' });
      expect(conversation.turns[1]?.failure?.messageKey).toBe('workflow.builder.failed');
    });

    it('fails a turn the session refuses to take, with the session’s own code — S-60', async () => {
      const conversation = await open();
      sessions.refusePrompt = Object.assign(new Error('quota'), {
        code: 'RATE_LIMITED',
        messageKey: 'session.error.rateLimited',
        params: { retryAfter: 3 },
      });
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });

      expect(conversation.turns[0]?.failure).toEqual({
        code: 'RATE_LIMITED',
        messageKey: 'session.error.rateLimited',
        params: { retryAfter: 3 },
      });
      // A prompt the session refused was never sent (plan 39, S-36).
      expect(conversation.turns[0]?.sent).toBe(0);
      sessions.refusePrompt = new Error('bare');
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      expect(conversation.turns[1]?.failure).toEqual({
        code: 'AGENT_UNAVAILABLE',
        messageKey: 'workflow.builder.failed',
        params: {},
      });
    });

    it('carries only the request later, and the text again when the person changed it — S-26, S-27', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'first', yaml: VALID });
      await answer(conversation, { reply: 'ok', yaml: null });
      await builder.turn(conversation.id, OWNER, { prompt: 'second', yaml: VALID });
      await answer(conversation, { reply: 'ok', yaml: null });
      await builder.turn(conversation.id, OWNER, { prompt: 'third', yaml: BROKEN });

      expect(sessions.prompts[1]).toBe(
        '## The request of the person\n<<<REQUEST\nsecond\nREQUEST>>>',
      );
      expect(sessions.prompts[2]).toContain('## The text in the editor now');
      expect(sessions.prompts[2]).toContain('workflow.error.');
    });

    it('reads the same body twice in the same state — S-53', async () => {
      const conversation = await open();

      expect(JSON.stringify(builder.read(conversation.id, OWNER))).toBe(
        JSON.stringify(builder.read(conversation.id, OWNER)),
      );
    });

    it('keeps at most its ceiling of turns, the oldest going first — D-20', async () => {
      const conversation = await open();
      for (let index = 0; index <= MAX_TURNS; index += 1) {
        await builder.turn(conversation.id, OWNER, { prompt: `p${String(index)}`, yaml: '' });
        await answer(conversation, { reply: 'ok', yaml: null });
      }

      expect(conversation.turns).toHaveLength(MAX_TURNS);
      expect(conversation.turns[0]?.prompt).toBe('p1');
    });
  });

  describe('the loop of validation — B-09', () => {
    it('sends a broken proposal back with its errors, fixing, round 1 — S-43, S-48', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, { reply: 'Here.', yaml: BROKEN });

      expect(conversation).toMatchObject({ state: 'fixing', round: 1 });
      expect(conversation.turns[0]?.proposal).toBeNull();
      expect(sessions.prompts[1]).toContain(`round 1 of ${String(BUILDER_MAX_ROUNDS)}`);
      expect(sessions.prompts[1]).toContain('steps.hello');

      await answer(conversation, { reply: 'Fixed.', yaml: ': : :' });
      expect(conversation).toMatchObject({ state: 'fixing', round: 2 });
    });

    it('keeps only the fixed proposal, with the first reply — S-44', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, { reply: 'Here.', yaml: BROKEN });
      await answer(conversation, { reply: 'Fixed.', yaml: VALID });

      expect(conversation.state).toBe('ready');
      expect(conversation.turns[0]).toMatchObject({
        reply: 'Here.',
        proposal: { valid: true, rounds: 1 },
      });
    });

    it('gives up after its rounds with the proposal marked, and is ready — S-45', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      for (let round = 0; round <= BUILDER_MAX_ROUNDS; round += 1) {
        await answer(conversation, { reply: 'r', yaml: BROKEN });
      }

      expect(conversation.state).toBe('ready');
      expect(conversation.turns[0]?.proposal).toMatchObject({
        valid: false,
        rounds: BUILDER_MAX_ROUNDS,
        errors: [expect.objectContaining({ path: expect.stringContaining('steps.hello') })],
      });
      expect(sessions.prompts).toHaveLength(1 + BUILDER_MAX_ROUNDS);
      // The request and one prompt per round — what the editor maps the session's prompts by (plan 39, S-36).
      expect(conversation.turns[0]?.sent).toBe(1 + BUILDER_MAX_ROUNDS);
      expect(trail.at(-1)?.details).toMatchObject({ valid: false, rounds: BUILDER_MAX_ROUNDS });
    });

    it('ends the loop with the reply of a correction that proposes nothing — S-46', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, { reply: 'Here.', yaml: BROKEN });
      await answer(conversation, { reply: 'I cannot: which folder?', yaml: null });

      expect(conversation.turns[0]).toMatchObject({
        status: 'answered',
        reply: 'I cannot: which folder?',
        proposal: null,
      });
    });

    it('starts the rounds again on each request — S-47', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, { reply: 'r', yaml: BROKEN });
      await answer(conversation, { reply: 'r', yaml: VALID });
      await builder.turn(conversation.id, OWNER, { prompt: 'q', yaml: VALID });
      await answer(conversation, { reply: 'r', yaml: BROKEN });

      expect(conversation.round).toBe(1);
    });

    it('logs each move with the state and the round — S-52', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await answer(conversation, { reply: 'r', yaml: BROKEN });
      await answer(conversation, { reply: 'r', yaml: VALID });

      // Each prompt sent is a move too, for the watches of the editor (plan 39, D-11).
      expect(moves).toEqual([
        'idle>idle:0',
        'idle>thinking:0',
        'thinking>thinking:0',
        'thinking>fixing:1',
        'fixing>fixing:1',
        'fixing>ready:0',
      ]);
    });
  });

  describe('the end, and the races — B-11', () => {
    it('refuses another person’s conversation, and one nobody has — S-38, S-51', async () => {
      const conversation = await open();

      expect(() => builder.read(conversation.id, 'auth|other')).toThrow(
        expect.objectContaining({ code: 'WORKFLOW_BUILDER_NOT_FOUND' }),
      );
      expect(() => builder.read('nobody', OWNER)).toThrow(
        expect.objectContaining({ code: 'WORKFLOW_BUILDER_NOT_FOUND' }),
      );
      await expect(
        builder.turn(conversation.id, 'auth|other', { prompt: 'p', yaml: '' }),
      ).rejects.toMatchObject({ code: 'WORKFLOW_BUILDER_NOT_FOUND' });
      await expect(builder.end(conversation.id, 'auth|other')).rejects.toMatchObject({
        code: 'WORKFLOW_BUILDER_NOT_FOUND',
      });
    });

    it('ends the session and forgets the conversation; twice is done — S-39', async () => {
      const conversation = await open();
      await builder.end(conversation.id, OWNER);
      await builder.end(conversation.id, OWNER);

      expect(sessions.gestures).toEqual(['close s1']);
      expect(() => builder.read(conversation.id, OWNER)).toThrow();
      // Another tab watching it learns it ended (plan 39, S-37).
      expect(conversation).toMatchObject({ state: 'ended', endedReason: 'closed' });
      expect(moves.at(-1)).toBe('idle>ended:0');
      expect(trail.at(-1)).toMatchObject({
        kind: 'workflow.builderClosed',
        subjectId: 'W1',
        subjectLabel: 'Review',
        details: expect.objectContaining({ reason: 'closedByPerson' }),
      });
    });

    it('refuses a request while another is answered, and the first goes on — S-54', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });

      await expect(
        builder.turn(conversation.id, OWNER, { prompt: 'q', yaml: '' }),
      ).rejects.toMatchObject({ code: 'WORKFLOW_BUILDER_BUSY' });
      await answer(conversation, { reply: 'r', yaml: null });
      expect(conversation.turns).toHaveLength(1);
    });

    it('runs two conversations of one workflow, each with its session — S-55', async () => {
      const first = await open();
      const second = await open();
      await builder.turn(first.id, OWNER, { prompt: 'p', yaml: '' });
      await builder.turn(second.id, OWNER, { prompt: 'q', yaml: '' });
      await answer(second, { reply: 'two', yaml: null });

      expect([first.sessionId, second.sessionId]).toEqual(['s1', 's2']);
      expect(first.state).toBe('thinking');
      expect(second.turns[0]?.reply).toBe('two');
    });

    it('ends with its session, failing the turn in course; a request then is refused — S-56', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      await builder.sessionEnded('s1', 'idleTimeout');
      await builder.sessionEnded('s1', 'idleTimeout');

      expect(conversation).toMatchObject({ state: 'ended', endedReason: 'idle' });
      expect(conversation.turns[0]).toMatchObject({
        status: 'failed',
        failure: { code: 'WORKFLOW_BUILDER_ENDED', params: { reason: 'idle' } },
      });
      await expect(
        builder.turn(conversation.id, OWNER, { prompt: 'q', yaml: '' }),
      ).rejects.toMatchObject({ code: 'WORKFLOW_BUILDER_ENDED', params: { reason: 'idle' } });
      await builder.end(conversation.id, OWNER);
      expect(sessions.gestures).toEqual([]);
      expect(trail.filter((entry) => entry.kind === 'workflow.builderClosed')).toHaveLength(2);
    });

    it('says why its session ended', () => {
      expect(endedReasonOf('idleTimeout')).toBe('idle');
      expect(endedReasonOf('failed')).toBe('failed');
      expect(endedReasonOf('closedByUser')).toBe('closed');
      expect(endedReasonOf('shutdown')).toBe('closed');
    });

    it('interrupts a turn in course when ended, and drops its late answer — S-57', async () => {
      const conversation = await open();
      await builder.turn(conversation.id, OWNER, { prompt: 'p', yaml: '' });
      sessions.refuseClose = new Error('gone');
      await builder.end(conversation.id, OWNER);
      await answer(conversation, { reply: 'late', yaml: VALID });
      await builder.sessionEnded('s1', 'closedByUser');

      expect(sessions.gestures).toEqual(['interrupt s1', 'close s1']);
      expect(ignored).toEqual(['close']);
      expect(conversation.turns[0]?.reply).toBeNull();
    });

    it('ignores an answer when nothing is being answered, or of a session it does not know', async () => {
      const conversation = await open();
      await answer(conversation, { reply: 'unasked', yaml: null });
      await builder.turnEnded({
        sessionId: 'sX',
        outcome: 'completed',
        structured: null,
        outputInvalid: false,
      });
      await builder.sessionEnded('sX', 'failed');

      expect(conversation.state).toBe('idle');
    });

    it('records opening, proposing and ending with the workflow and the folder, never a text — S-59', async () => {
      const conversation = await open({ model: 'big' });
      await builder.turn(conversation.id, OWNER, { prompt: 'the secret', yaml: '' });
      await answer(conversation, { reply: 'r', yaml: VALID });
      await builder.end(conversation.id, OWNER);

      expect(trail.map((entry) => entry.kind)).toEqual([
        'workflow.builderOpened',
        'workflow.builderProposed',
        'workflow.builderClosed',
      ]);
      expect(trail[0]).toMatchObject({
        userId: OWNER,
        subjectId: 'W1',
        details: { conversation: conversation.id, workspace: '/home/someone/app', model: 'big' },
      });
      expect(JSON.stringify(trail)).not.toContain('the secret');
      expect(JSON.stringify(trail)).not.toContain('format: remote-claude');
    });
  });
});
