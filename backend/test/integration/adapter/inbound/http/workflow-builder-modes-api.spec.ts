import { mkdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import path from 'node:path';

import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { stringify } from 'yaml';

import { CloseSessionUseCase, SessionRegistry } from '@application/session';
import { UserId } from '@domain/auth';
import { SUBJECT } from '../../../../support/app/test-app';
import { aRunRecord } from '../../../../support/builders/run-record.builder';
import { waitFor } from '../../../../support/app/wait-for';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

const TEXT = workflowText('Avisar', '  hello:\n    action: notify\n    message: "oi"\n');

/**
 * The assistant beyond the editor, against the real application (plan 41, F1): the files of a real
 * folder, a run that really failed, a conversation with no workflow — over PostgreSQL and the
 * scripted SDK.
 */
describe('the workflow assistant in each situation', () => {
  let w: WorkflowApp;
  let workflowId: string;
  let folder: string;

  beforeAll(async () => {
    w = await startWorkflowApp({ RC_SESSION_MAX_CONCURRENT: '2' });
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    for (const live of w.harness.app.get(SessionRegistry).all()) {
      await w.harness.app
        .get(CloseSessionUseCase)
        .execute(live.session.id.value, UserId.create(SUBJECT));
    }
    await w.reset();
    folder = path.join(w.root, 'attachments');
    rmSync(folder, { recursive: true, force: true });
    mkdirSync(folder);
    workflowId = await create();
  });

  async function create(text = TEXT): Promise<string> {
    const created = await w
      .http()
      .post('/workflows')
      .set(w.auth())
      .send({ yaml: text })
      .expect(201);
    return created.body.id as string;
  }

  const open = (body: Record<string, unknown>) =>
    w
      .http()
      .post('/workflow-builder/conversations')
      .set(w.auth())
      .send({ locale: 'pt-BR', ...body });

  const ask = (id: string, body: Record<string, unknown>) =>
    w
      .http()
      .post(`/workflow-builder/conversations/${id}/turns`)
      .set(w.auth())
      .send({ prompt: 'p', yaml: TEXT, ...body });

  const bind = (id: string, to: string) =>
    w.http().patch(`/workflow-builder/conversations/${id}`).set(w.auth()).send({ workflowId: to });

  /** The last turn of the conversation [id], once it is answered. */
  async function answered(id: string) {
    const body = await waitFor(
      `conversation ${id} settles`,
      async () => {
        const read = await w.http().get(`/workflow-builder/conversations/${id}`).set(w.auth());
        return read.body as { state: string; turns: Record<string, unknown>[] };
      },
      (conversation) => conversation.state === 'ready',
      15_000,
    );
    return body.turns.at(-1);
  }

  describe('what a request asks — B-02, B-03, B-05', () => {
    it('refuses six files, a path of 513 characters and an intent it does not know — S-05', async () => {
      const { body } = await open({ workflowId, workspace: folder });
      const id = body.id as string;
      for (const bad of [
        { attachments: ['a', 'b', 'c', 'd', 'e', 'f'] },
        { attachments: ['a'.repeat(513)] },
        { intent: 'sing' },
      ]) {
        const refused = await ask(id, bad);
        expect(refused.status).toBe(400);
        expect(refused.body.error.code).toBe('INVALID_INPUT');
      }
    });

    it('refuses a diagnosis with no run, and a build with no workflow — S-06', async () => {
      for (const bad of [{ purpose: 'diagnose' }, { purpose: 'build', workspace: folder }]) {
        const refused = await open(bad);
        expect(refused.status).toBe(400);
        expect(refused.body.error.code).toBe('INVALID_INPUT');
      }
      expect(w.harness.app.get(SessionRegistry).all()).toHaveLength(0);
    });

    it('answers a review with its findings — S-24, S-25', async () => {
      w.script.structuredOutput = {
        reply: 'Dois riscos.',
        yaml: null,
        findings: [
          { severity: 'high', step: 'hello', text: 'sem teto' },
          { severity: 'low', step: 'fantasma', text: 'custo' },
        ],
      };
      const { body } = await open({ purpose: 'review', workflowId, workspace: folder });
      await ask(body.id as string, { intent: 'review' }).expect(202);

      expect(await answered(body.id as string)).toMatchObject({
        intent: 'review',
        proposal: null,
        findings: [
          { severity: 'high', step: 'hello', text: 'sem teto' },
          { severity: 'low', step: null, text: 'fantasma: custo' },
        ],
      });
    });
  });

  describe('the files it mentions — B-04', () => {
    let id: string;

    beforeEach(async () => {
      w.script.structuredOutput = { reply: 'r', yaml: null };
      id = (await open({ workflowId, workspace: folder })).body.id as string;
    });

    const refusal = async (file: string) => {
      const refused = await ask(id, { attachments: [file] });
      return [refused.status, refused.body.error.code, refused.body.error.params?.file];
    };

    it('go in the prompt, a `.env` as any other text — S-14, S-18', async () => {
      writeFileSync(path.join(folder, 'plan.md'), 'the plan of the folder');
      writeFileSync(path.join(folder, '.env'), 'KEY=value');
      const sent = await ask(id, { attachments: ['plan.md', '.env'] });

      expect(sent.status).toBe(202);
      expect(sent.body.turns[0].attachments).toEqual(['plan.md', '.env']);
      await answered(id);
      expect(w.record.prompts.at(-1)).toContain('the plan of the folder');
      expect(w.record.prompts.at(-1)).toContain('KEY=value');
    });

    it('never leave the folder: `..`, an absolute path, a link to the outside — S-17', async () => {
      writeFileSync(path.join(w.root, 'outside.txt'), 'secret');
      symlinkSync(path.join(w.root, 'outside.txt'), path.join(folder, 'link.txt'));
      for (const file of ['../outside.txt', '/etc/hostname', 'link.txt']) {
        expect(await refusal(file)).toEqual([422, 'WORKFLOW_BUILDER_ATTACHMENT_OUTSIDE', file]);
      }
    });

    it('are texts that are there: a binary, a folder and nothing are refused by name — S-18, S-19', async () => {
      writeFileSync(path.join(folder, 'image.png'), Buffer.from([1, 0, 2, 0]));
      mkdirSync(path.join(folder, 'sub'));
      expect(await refusal('image.png')).toEqual([
        422,
        'WORKFLOW_BUILDER_ATTACHMENT_REFUSED',
        'image.png',
      ]);
      expect(await refusal('sub')).toEqual([422, 'WORKFLOW_BUILDER_ATTACHMENT_REFUSED', 'sub']);
      expect(await refusal('gone.md')).toEqual([
        422,
        'WORKFLOW_BUILDER_ATTACHMENT_MISSING',
        'gone.md',
      ]);
    });

    it('have a ceiling each — S-15', async () => {
      writeFileSync(path.join(folder, 'big.txt'), 'x'.repeat(64 * 1024 + 1));
      expect(await refusal('big.txt')).toEqual([
        422,
        'WORKFLOW_BUILDER_ATTACHMENT_TOO_LARGE',
        'big.txt',
      ]);
      const after = await ask(id, {});
      expect(after.status).toBe(202);
      expect(after.body.turns).toHaveLength(1);
    });
  });

  describe('a run that failed — B-06', () => {
    /** A run whose only step fails: the answer of its session never held its schema. */
    async function failedRun(): Promise<string> {
      w.script.structuredOutput = 'retriesExhausted';
      const runId = await w.start(
        workflowText(
          'Falhar',
          `  ask:\n    action: session.start\n    workspace: ${folder}\n    prompt: "responda"\n    permissions: rules-then-human\n    output:\n      schema:\n        answer: { type: text }\n`,
        ),
      );
      await w.settled(runId, 'failed');
      return runId;
    }

    it('opens in its folder, the error and the text that ran in the first prompt — S-28, S-29', async () => {
      const runId = await failedRun();
      const opened = await open({ purpose: 'diagnose', runId });

      expect(opened.status).toBe(201);
      expect(opened.body).toMatchObject({ purpose: 'diagnose', runId, workspace: folder });
      expect(opened.body.workflowId).not.toBeNull();
      w.script.structuredOutput = { reply: 'Foi o formato.', yaml: null };
      await ask(opened.body.id as string, { prompt: 'por que falhou?' }).expect(202);
      await answered(opened.body.id as string);
      const prompt = w.record.prompts.at(-1) ?? '';
      expect(prompt).toContain('## The run of this workflow that failed');
      expect(prompt).toContain('at the step "ask": invalidOutput');
      expect(prompt).toContain('name: Falhar');
    });

    it('is refused when it went well, and is another person’s as if it were not there — S-30, S-31', async () => {
      const well = await w.start(TEXT);
      await w.settled(well, 'succeeded');
      const refused = await open({ purpose: 'diagnose', runId: well, workspace: folder });
      expect([refused.status, refused.body.error.code]).toEqual([
        409,
        'WORKFLOW_BUILDER_RUN_NOT_FAILED',
      ]);

      const runId = await failedRun();
      const stranger = await w.identity.accessToken({ subject: 'auth|stranger' });
      const foreign = await w
        .http()
        .post('/workflow-builder/conversations')
        .set({ authorization: `Bearer ${stranger}` })
        .send({ purpose: 'diagnose', runId, locale: 'en' });
      expect([foreign.status, foreign.body.error.code]).toEqual([404, 'WORKFLOW_RUN_NOT_FOUND']);
    });

    it('is refused when it was imported — S-32', async () => {
      const imported = await w
        .http()
        .post('/workflow-runs/import')
        .set(w.auth())
        .attach('file', Buffer.from(stringify(aRunRecord({ status: 'failed' }))), 'r.run.yaml')
        .expect(201);
      const refused = await open({
        purpose: 'diagnose',
        runId: imported.body.results[0].created.runId as string,
        workspace: folder,
      });
      expect([refused.status, refused.body.error.code]).toEqual([409, 'WORKFLOW_RUN_IMPORTED']);
    });
  });

  describe('a new workflow, described — B-07', () => {
    it('opens with no workflow, proposes one, and goes to the one made of it — S-35, S-36, S-41', async () => {
      w.script.structuredOutput = { reply: 'Aqui.', yaml: TEXT };
      const opened = await open({ purpose: 'create', workspace: folder });
      expect(opened.status).toBe(201);
      expect(opened.body).toMatchObject({ purpose: 'create', workflowId: null });
      const [live] = w.harness.app.get(SessionRegistry).all();
      expect(live?.session.startedBy).toEqual({ kind: 'builder', workflowId: null });

      const id = opened.body.id as string;
      const before = await w.http().get('/workflows').set(w.auth()).expect(200);
      await ask(id, { prompt: 'me avise', yaml: '' }).expect(202);
      expect(await answered(id)).toMatchObject({ proposal: { valid: true } });
      expect(w.record.prompts.at(-1)).not.toContain('## The text in the editor now');
      const after = await w.http().get('/workflows').set(w.auth()).expect(200);
      expect(after.body.items).toHaveLength(before.body.items.length as number);

      const made = await create();
      const bound = await bind(id, made);
      expect(bound.status).toBe(200);
      expect(bound.body).toMatchObject({ id, workflowId: made, sessionId: opened.body.sessionId });
    });

    it('goes to no workflow that is not there, and only once — S-37…S-40', async () => {
      const id = (await open({ purpose: 'create', workspace: folder })).body.id as string;
      const gone = await bind(id, 'NOPE');
      expect([gone.status, gone.body.error.code]).toEqual([404, 'WORKFLOW_NOT_FOUND']);

      const statuses = (await Promise.all([bind(id, workflowId), bind(id, workflowId)])).map(
        (response) => response.status,
      );
      expect(statuses.sort()).toEqual([200, 409]);
      const again = await bind(id, workflowId);
      expect([again.status, again.body.error.code]).toEqual([
        409,
        'WORKFLOW_BUILDER_ALREADY_BOUND',
      ]);
      await w
        .http()
        .patch(`/workflow-builder/conversations/${id}`)
        .set(w.auth())
        .send({})
        .expect(400);
    });

    it('counts in the ceiling of sessions like any other — S-42', async () => {
      await open({ purpose: 'create', workspace: folder }).expect(201);
      await open({ workflowId, workspace: folder }).expect(201);
      const refused = await open({ purpose: 'create', workspace: folder });
      expect([refused.status, refused.body.error.code]).toEqual([429, 'SESSION_LIMIT_REACHED']);
    });
  });
});
