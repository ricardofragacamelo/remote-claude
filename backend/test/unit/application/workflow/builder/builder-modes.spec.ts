import { beforeEach, describe, expect, it } from 'vitest';

import type { BuilderFailure, Conversation } from '@application/workflow';
import { builderHarness, OWNER } from '../../../../support/workflow/builder-harness';
import type { BuilderHarness } from '../../../../support/workflow/builder-harness';

const TEXT = `format: remote-claude/workflow@1
name: "Notify" # the team
trigger: { on: manual }
steps:
  hello:
    action: notify
    message: "hi"
`;
const DESCRIBED = TEXT.replace('trigger:', 'description: "Tells the team."\ntrigger:');
const FAILURE: BuilderFailure = {
  runId: 'r1',
  workflowId: 'W1',
  version: 4,
  source: TEXT,
  path: [],
  step: 'hello',
  error: null,
  workspace: '/srv/failed',
};

describe('the assistant beyond the editor — plan 41, F1', () => {
  let h: BuilderHarness;
  let conversation: Conversation;

  beforeEach(async () => {
    h = builderHarness();
    conversation = await h.open();
  });

  const ask = (extra: object = {}, yaml = TEXT) =>
    h.builder.turn(conversation.id, OWNER, { prompt: 'p', yaml, ...extra });
  const turn = () => conversation.turns.at(-1);

  describe('what was asked, and what comes of it — B-03, B-05', () => {
    it('drops a proposal nobody asked for in an explanation, and says so in the log — S-10', async () => {
      await ask({ intent: 'explain' });
      expect(h.sessions.prompts.at(-1)).toContain('Explain, and propose nothing');
      await h.answer(conversation, { reply: 'It tells the team.', yaml: TEXT });

      expect(turn()).toMatchObject({
        intent: 'explain',
        status: 'answered',
        reply: 'It tells the team.',
        proposal: null,
      });
      expect(h.notes).toEqual([
        { what: 'proposalDropped', fields: { intent: 'explain', length: TEXT.length } },
      ]);
    });

    it('carries the step the request is about; one that is not there goes without, said in the log — S-11', async () => {
      await ask({ focus: 'hello' });
      expect(h.sessions.prompts.at(-1)).toContain('## The step the request is about: hello');
      expect(turn()?.focus).toBe('hello');
      await h.answer(conversation, { reply: 'r', yaml: null });

      await ask({ focus: 'ghost' });
      expect(h.sessions.prompts.at(-1)).not.toContain('## The step the request is about');
      expect(turn()?.focus).toBeNull();
      await h.answer(conversation, { reply: 'r', yaml: null });

      await ask({ focus: 'hello' }, '');
      expect(turn()?.focus).toBeNull();
      expect(h.notes.map((note) => note.what)).toEqual(['focusMissing', 'focusMissing']);
    });

    it('keeps the findings of a review, and none of another turn — S-24, S-25', async () => {
      const findings = [
        { severity: 'high', step: 'hello', text: 'no ceiling' },
        { severity: 'low', step: 'ghost', text: 'cost' },
      ];
      await ask({ intent: 'review' });
      await h.answer(conversation, { reply: 'Two.', yaml: null, findings });
      expect(turn()).toMatchObject({
        reply: 'Two.',
        findings: [findings[0], { severity: 'low', step: null, text: 'ghost: cost' }],
      });

      await ask();
      await h.answer(conversation, { reply: 'r', yaml: null, findings });
      expect(turn()?.findings).toEqual([]);
    });

    it('cuts 25 findings at 20, said in the log, and answers none as an empty list — S-26, S-27', async () => {
      await ask({ intent: 'review' });
      const findings = Array.from({ length: 25 }, () => ({
        severity: 'low',
        step: null,
        text: 'x',
      }));
      await h.answer(conversation, { reply: 'Many.', yaml: null, findings });
      expect(turn()?.findings).toHaveLength(20);
      expect(h.notes).toEqual([{ what: 'findingsCut', fields: { answered: 25, kept: 20 } }]);

      await ask({ intent: 'review' });
      await h.answer(conversation, { reply: 'Nothing.', yaml: null });
      expect(turn()).toMatchObject({ status: 'answered', reply: 'Nothing.', findings: [] });
    });
  });

  describe('a description, and nothing else — B-03', () => {
    beforeEach(() => ask({ intent: 'describe' }));

    it('proposes the person’s own text with only that line new — S-12, S-87', async () => {
      // The assistant wrote it its own way, without the comment: only the description is taken.
      await h.answer(conversation, {
        reply: 'Here.',
        yaml: DESCRIBED.replace(' # the team', '').replace('"hi"', 'hi'),
      });
      expect(turn()?.proposal).toMatchObject({ yaml: DESCRIBED, valid: true, rounds: 0 });
    });

    it('cuts one of 600 characters, so it is still valid — S-84', async () => {
      const long = DESCRIBED.replace('Tells the team.', 'x'.repeat(600));
      await h.answer(conversation, { reply: 'Here.', yaml: long });
      expect(turn()?.proposal?.valid).toBe(true);
      expect(turn()?.proposal?.yaml).toContain(`description: "${'x'.repeat(500)}"\n`);
    });

    it('sends back one that changes a step, and keeps the next — S-12', async () => {
      await h.answer(conversation, { reply: 'a', yaml: DESCRIBED.replace('"hi"', '"bye"') });
      expect(conversation).toMatchObject({ state: 'fixing', round: 1 });
      expect(h.sessions.prompts.at(-1)).toContain('It also changed: steps.hello.');

      await h.answer(conversation, { reply: 'b', yaml: DESCRIBED });
      expect(turn()).toMatchObject({ reply: 'a', proposal: { valid: true, rounds: 1 } });
    });

    it('ends marked, saying what it changed, when it changes something every time — S-13', async () => {
      for (let round = 0; round <= 3; round += 1) {
        await h.answer(conversation, { reply: 'a', yaml: DESCRIBED.replace('"hi"', '"bye"') });
      }
      expect(conversation.state).toBe('ready');
      expect(turn()?.proposal).toMatchObject({
        valid: false,
        rounds: 3,
        errors: [
          {
            path: 'steps.hello',
            messageKey: 'workflow.builder.describeChanged',
            params: { changed: 'steps.hello' },
          },
        ],
      });
    });

    it('sends back an answer with no description, and one that does not read', async () => {
      await h.answer(conversation, { reply: 'a', yaml: TEXT });
      expect(h.sessions.prompts.at(-1)).toContain('It also changed: description.');
      await h.answer(conversation, { reply: 'a', yaml: 'a: [b' });
      expect(h.sessions.prompts.at(-1)).toContain('It also changed: format.');
      expect(conversation.round).toBe(2);
    });
  });

  it('keeps what the assistant wrote of a text in one line', async () => {
    const inline = `{ format: remote-claude/workflow@1, trigger: { on: manual }, steps: { a: { action: notify, message: hi } } }`;
    await ask({ intent: 'describe' }, inline);
    const answered = inline.replace('trigger', 'description: New, trigger');
    await h.answer(conversation, { reply: 'a', yaml: answered });
    expect(turn()?.proposal?.yaml).toBe(answered);
  });

  it('proposes no description of a text that does not read — D-12', async () => {
    await ask({ intent: 'describe' }, 'a: [b');
    await h.answer(conversation, { reply: 'I cannot read it.', yaml: DESCRIBED });
    expect(turn()).toMatchObject({ status: 'answered', proposal: null });
    expect(h.notes).toEqual([{ what: 'descriptionUnreadable', fields: {} }]);
  });

  describe('the files a request mentions — B-04', () => {
    it('go fenced, named in the turn, with a line each in the log — S-14, S-20', async () => {
      h.state.files.set('docs/a.md', { kind: 'read', text: 'secret plan', bytes: 11 });
      await ask({ attachments: ['docs/a.md'] });

      expect(h.sessions.prompts.at(-1)).toContain('### docs/a.md\n<<<DATA\nsecret plan\nDATA>>>');
      expect(turn()?.attachments).toEqual(['docs/a.md']);
      expect(h.notes).toEqual([
        { what: 'attachmentRead', fields: { path: 'docs/a.md', bytes: 11 } },
      ]);
    });

    it('are read again at every turn — S-22', async () => {
      h.state.files.set('a', { kind: 'read', text: 'first', bytes: 5 });
      await ask({ attachments: ['a'] });
      await h.answer(conversation, { reply: 'r', yaml: null });
      h.state.files.set('a', { kind: 'read', text: 'second', bytes: 6 });
      await ask({ attachments: ['a'] });
      expect(h.sessions.prompts.at(-1)).toContain('second');
    });

    it('refuse the request when one is gone, and the conversation goes on — S-23', async () => {
      await expect(ask({ attachments: ['gone'] })).rejects.toMatchObject({
        code: 'WORKFLOW_BUILDER_ATTACHMENT_MISSING',
      });
      expect(conversation).toMatchObject({ state: 'idle', turns: [] });
      await ask();
      expect(conversation.state).toBe('thinking');
    });
  });

  it('takes one of two requests sent together — S-54', async () => {
    const results = await Promise.allSettled([ask(), ask()]);
    expect(results.map((result) => result.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(conversation.turns).toHaveLength(1);
  });

  describe('the run that failed — B-06', () => {
    const diagnose = (overrides: object = {}) =>
      h.open({ purpose: 'diagnose', runId: 'r1', workflowId: null, workspace: null, ...overrides });

    it('opens on its workflow, in the folder of the step that failed — S-28, S-99', async () => {
      h.state.failure = FAILURE;
      const opened = await diagnose();

      expect(opened).toMatchObject({
        purpose: 'diagnose',
        workflowId: 'W1',
        workflowName: 'Review',
      });
      expect(h.sessions.opened.at(-1)).toMatchObject({
        workflowId: 'W1',
        workspace: '/srv/failed',
      });
      expect(h.trail.at(-1)).toMatchObject({
        kind: 'workflow.builderOpened',
        details: { purpose: 'diagnose', run: 'r1' },
      });
      await h.builder.turn(opened.id, OWNER, { prompt: 'why?', yaml: TEXT });
      expect(h.sessions.prompts.at(-1)).toContain('## The run of this workflow that failed');
    });

    it('opens in the folder the person chose, when they chose one — S-100', async () => {
      h.state.failure = FAILURE;
      await diagnose({ workspace: '/srv/chosen' });
      expect(h.sessions.opened.at(-1)?.workspace).toBe('/srv/chosen');
    });

    it('asks for a folder when the run used none, opening nothing — S-100', async () => {
      h.state.failure = { ...FAILURE, workspace: null };
      await expect(diagnose()).rejects.toMatchObject({ code: 'WORKFLOW_BUILDER_FOLDER_NEEDED' });
      expect(h.sessions.opened).toHaveLength(1);
    });

    it('is not there without a workflow to fix', async () => {
      h.state.failure = { ...FAILURE, workflowId: null };
      await expect(diagnose()).rejects.toMatchObject({ code: 'WORKFLOW_NOT_FOUND' });
      await expect(h.open({ workflowId: null })).rejects.toMatchObject({
        code: 'WORKFLOW_NOT_FOUND',
      });
    });
  });

  describe('a new workflow, described — B-07', () => {
    beforeEach(async () => {
      conversation = await h.open({ purpose: 'create', workflowId: null });
    });

    it('opens with no workflow, and its first prompt shows no text — S-35', async () => {
      expect(h.sessions.opened.at(-1)?.workflowId).toBeNull();
      expect(h.trail.at(-1)).toMatchObject({
        subjectId: conversation.id,
        subjectLabel: '/home/someone/app',
      });
      await ask({}, '');
      expect(h.sessions.prompts.at(-1)).not.toContain('## The text in the editor now');
    });

    it('goes to the workflow made of it, on the same session, and who watches is told — S-36', async () => {
      const moves = h.moves.length;
      const bound = await h.builder.bind(conversation.id, OWNER, 'W1');
      expect(bound).toMatchObject({ workflowId: 'W1', workflowName: 'Review' });
      expect(h.moves).toHaveLength(moves + 1);
    });

    it('does not go to a workflow that is not the person’s, and can go to another — S-37', async () => {
      await expect(h.builder.bind(conversation.id, OWNER, 'W9')).rejects.toMatchObject({
        code: 'WORKFLOW_NOT_FOUND',
      });
      await expect(h.builder.bind(conversation.id, OWNER, 'W1')).resolves.toBeDefined();
    });

    it('goes once: the second time changes nothing — S-38, S-39', async () => {
      await h.builder.bind(conversation.id, OWNER, 'W1');
      await expect(h.builder.bind(conversation.id, OWNER, 'W1')).rejects.toMatchObject({
        code: 'WORKFLOW_BUILDER_ALREADY_BOUND',
      });
      expect(conversation.workflowId).toBe('W1');
    });

    it('goes to one of two, when both ask together — S-40', async () => {
      const results = await Promise.allSettled([
        h.builder.bind(conversation.id, OWNER, 'W1'),
        h.builder.bind(conversation.id, OWNER, 'W2'),
      ]);
      expect(results.map((result) => result.status)).toEqual(['fulfilled', 'rejected']);
      expect(conversation.workflowId).toBe('W1');
    });
  });
});
