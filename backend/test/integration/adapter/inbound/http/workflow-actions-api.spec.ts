import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import {
  CloseSessionUseCase,
  SessionRegistry,
  SetSessionPermissionModeUseCase,
} from '@application/session';
import { GrantPermissionRuleUseCase } from '@application/permission';
import { UserId } from '@domain/auth';
import { SessionId } from '@domain/session';
import { SUBJECT } from '../../../../support/app/test-app';
import { waitFor } from '../../../../support/app/wait-for';
import { startWorkflowApp, workflowText } from '../../../../support/workflow/workflow-app';
import type { WorkflowApp } from '../../../../support/workflow/workflow-app';

type RequestRow = Record<string, unknown> & {
  readonly status: string;
  readonly decision: string | null;
  readonly via: string | null;
  readonly session_id: string;
};

/**
 * The permission policies of the sessions a run opens, `notify`, `decision.request` and
 * `workflow.run`, against the real permission module, notification centre and box of plan 31 (plan
 * 32, B-27, B-28).
 */
describe('the actions of a run', () => {
  let w: WorkflowApp;
  const owner = UserId.create(SUBJECT);

  beforeAll(async () => {
    w = await startWorkflowApp();
  });

  afterAll(async () => {
    await w.stop();
  });

  beforeEach(async () => {
    for (const live of w.harness.app.get(SessionRegistry).all()) {
      await w.harness.app.get(CloseSessionUseCase).execute(live.session.id.value, owner);
    }
    await w.reset();
  });

  const session = (permissions: string, fixture: string, extra = '') =>
    `  work:\n    action: session.start\n    workspace: ${w.root}\n    prompt: "[fixture:${fixture}] trabalhe"\n    permissions: ${permissions}\n${extra}`;
  const requests = () =>
    w.query<RequestRow>(sql`SELECT status, decision, via, session_id FROM permission_requests`);
  const sessionOf = async (runId: string) =>
    (await w.until(runId, (run) => run.steps[0]?.session != null, 'a session')).steps[0]?.session
      ?.id as string;
  const pending = (what: string) =>
    waitFor(what, requests, (rows) => rows.some((row) => row.status === 'pending'), 15_000);

  describe('the permission policies — B-27', () => {
    it('ask-human puts the request to a person, visible in the box — S-134', async () => {
      const runId = await w.start(workflowText('Pergunta', session('ask-human', 'outcome-turn')));
      await pending('the request on screen');
      const open = await w.http().get('/decisions').set(w.auth()).expect(200);

      expect(open.body.items).toHaveLength(1);
      expect((await w.read(runId)).status).toBe('waiting');
    });

    it('rules-then-human runs what a rule allows, and asks the rest — S-135', async () => {
      await w.harness.app.get(GrantPermissionRuleUseCase).execute({
        userId: owner,
        pattern: 'shell(sh -c "exit 3")',
        decision: 'allow',
        scope: 'project',
        projectPath: { trusted: w.root },
        expiresAt: null,
        grantedVia: 'approval',
      });
      const ruled = await w.start(
        workflowText('Regra', session('rules-then-human', 'outcome-turn')),
      );
      await w.settled(ruled, 'succeeded');
      expect((await requests()).map((row) => [row.decision, row.via])).toEqual([['allow', 'rule']]);

      await w.start(workflowText('Resto', session('rules-then-human', 'plan-turn')));
      await pending('the rest asked');
      expect((await w.http().get('/decisions').set(w.auth())).body.items).toHaveLength(1);
    });

    it('rules-only refuses at once what no rule allows, with no request on screen — S-136', async () => {
      const runId = await w.start(workflowText('SoRegras', session('rules-only', 'outcome-turn')));
      const sessionId = await sessionOf(runId);
      await w.settled(runId, 'succeeded');
      const mine = (await requests()).filter((row) => row.session_id === sessionId);

      // An automatic refusal is recorded as the deadline's and the read-only gate's are.
      expect(mine.map((row) => [row.status, row.decision, row.via])).toEqual([
        ['expired', 'deny', 'rulesOnly'],
      ]);
      expect((await w.http().get('/decisions').set(w.auth())).body.items).toEqual([]);
    });

    it('read-only opens the session read-only, and the gate refuses the write — S-137', async () => {
      const runId = await w.start(
        workflowText('Leitura', session('read-only', 'tool-turn', '    closeAfter: false\n')),
      );
      const sessionId = await sessionOf(runId);
      await w.settled(runId, 'succeeded');

      expect(
        w.harness.app.get(SessionRegistry).find(SessionId.create(sessionId))?.session
          .permissionMode,
      ).toBe('readOnly');
      expect(
        (await requests()).some((row) => row.via === 'readOnly' && row.decision === 'deny'),
      ).toBe(true);
    });

    it('a person may still change the mode of a workflow’s session; its policy stays — S-139', async () => {
      const runId = await w.start(
        workflowText('Modo', session('rules-only', 'text-turn', '    closeAfter: false\n')),
      );
      const sessionId = await sessionOf(runId);
      await w.settled(runId, 'succeeded');
      await w.harness.app
        .get(SetSessionPermissionModeUseCase)
        .execute(sessionId, 'acceptEdits', owner);
      const live = w.harness.app.get(SessionRegistry).find(SessionId.create(sessionId));

      expect(live?.session.permissionMode).toBe('acceptEdits');
      expect(live?.session.approval.policy).toBe('rulesOnly');
    });

    it('auto runs what its list approves, once in the trail as the policy, with the run — S-239, S-240, S-244', async () => {
      const runId = await w.start(
        workflowText(
          'Auto',
          session(
            'auto',
            'outcome-turn',
            '    allow:\n      - { kind: shell, command: "sh -c *" }\n',
          ),
        ),
      );
      const sessionId = await sessionOf(runId);
      await w.settled(runId, 'succeeded');
      const rows = (await requests()).filter((row) => row.session_id === sessionId);

      expect(rows.map((row) => [row.status, row.decision, row.via, row.session_id])).toEqual([
        ['resolved', 'allow', 'sessionPolicy', sessionId],
      ]);
      const origin = await w.query<{ workflow_run_id: string }>(
        sql`SELECT workflow_run_id FROM session_origins WHERE workflow_run_id = ${runId}`,
      );
      expect(origin).toHaveLength(1);
      expect((await w.read(runId)).steps[0]?.step).toBe('work');
    });

    it('auto asks a compound line whose every part does not match — S-240', async () => {
      await w.start(
        workflowText(
          'Composto',
          session('auto', 'plan-turn', '    allow:\n      - { kind: shell, command: "echo *" }\n'),
        ),
      );
      await pending('the compound line asked');
      expect((await requests()).every((row) => row.via === null)).toBe(true);
    });

    it('auto does not approve a path outside the folder of the step — S-242', async () => {
      await w.start(
        workflowText(
          'Fora',
          session('auto', 'tool-turn', '    allow:\n      - { kind: file.write, under: src/ }\n'),
        ),
      );
      await pending('the write outside asked');
    });

    it('freezes the list when the session opens: a new version changes only the next — S-243', async () => {
      const first = '    allow:\n      - { kind: shell, command: "echo *" }\n';
      const parallel = 'limits: { concurrency: parallel, maxParallel: 3 }';
      const { id } = await w.activate(
        workflowText('Versoes', session('auto', 'plan-turn', first), parallel),
      );
      const runId = await w.runOf(id);
      const sessionId = await sessionOf(runId);
      const saved = await w
        .http()
        .put(`/workflows/${id}`)
        .set(w.auth({ 'if-match': '1' }))
        .send({
          yaml: workflowText(
            'Versoes',
            session(
              'auto',
              'text-turn',
              '    closeAfter: false\n    allow:\n      - { kind: shell, command: "ls *" }\n',
            ),
            parallel,
          ),
        });
      await w
        .http()
        .post(`/workflows/${id}/activation`)
        .set(w.auth())
        .send({ version: 2, contentHash: saved.body.latest.head.contentHash })
        .expect(200);

      expect(
        w.harness.app.get(SessionRegistry).find(SessionId.create(sessionId))?.session.approval
          .allow,
      ).toEqual([{ kind: 'shell', under: null, command: 'echo *' }]);
      const next = await w.runOf(id);
      const nextSession = await sessionOf(next);
      expect(
        w.harness.app.get(SessionRegistry).find(SessionId.create(nextSession))?.session.approval
          .allow,
      ).toEqual([{ kind: 'shell', under: null, command: 'ls *' }]);
    });
  });

  it('notify keeps the message in the centre and says where it got — S-140', async () => {
    const runId = await w.start(
      workflowText('Aviso', '  tell: { action: notify, message: "pronto", severity: warning }\n'),
    );
    const run = await w.settled(runId, 'succeeded');
    const entries = await w.query<{ message_key: string; severity: string }>(
      sql`SELECT message_key, severity FROM notifications`,
    );

    expect(run.steps[0]?.output).toEqual({ delivered: ['center'] });
    expect(entries).toEqual([{ message_key: 'notification.workflow.notify', severity: 'warning' }]);
  });

  describe('decision.request — B-28', () => {
    const DECIDE =
      '  ask:\n    action: decision.request\n    title: Seguir?\n    questions:\n      - prompt: Seguimos?\n        options: [Sim, Não]\n';

    it('opens a decision in the box, waits, and wakes once with the answer — S-141, S-142', async () => {
      const runId = await w.start(workflowText('Decisao', DECIDE));
      await w.until(runId, (run) => run.wait?.kind === 'decision', 'waiting for the decision');
      const open = await w.http().get('/decisions').set(w.auth()).expect(200);
      const decisionId = open.body.items[0].id as string;
      const answer = () =>
        w
          .http()
          .post(`/decisions/${decisionId}/answer`)
          .set(w.auth())
          .send({ answers: [{ questionId: 'q1', selected: ['o1'] }] });
      const statuses = (await Promise.all([answer(), answer()]))
        .map((reply) => reply.status)
        .sort();
      const run = await w.settled(runId, 'succeeded');

      expect(statuses[0]).toBe(200);
      expect(run.decisions).toEqual([{ decisionId, stepSeq: 1, step: 'ask', itemIndex: null }]);
      expect(run.steps).toHaveLength(1);
      expect(run.steps[0]?.output).toMatchObject({
        answers: [expect.objectContaining({ questionId: 'q1', selected: ['o1'] })],
        by: 'user',
        from: 'web',
      });
    });
  });

  describe('workflow.run — B-28', () => {
    const CHILD = workflowText(
      'Filho',
      '  tell: { action: notify, message: "{{ inputs.alvo }}" }\n',
      'inputs:\n  alvo: { type: text, label: Alvo }',
    );

    it('runs the child one level deeper and gives its outputs back — S-144', async () => {
      await w.activate(CHILD);
      const parent = await w.start(
        workflowText(
          'Pai',
          '  sub:\n    action: workflow.run\n    workflow: Filho\n    inputs: { alvo: x }\n',
        ),
      );
      const run = await w.settled(parent, 'succeeded');
      const output = run.steps[0]?.output as { runId: string; steps: Record<string, unknown> };
      const child = await w.read(output.runId);

      expect(child).toMatchObject({
        parentRunId: parent,
        depth: run.depth + 1,
        status: 'succeeded',
      });
      expect(output.steps).toEqual({ tell: { delivered: ['center'] } });
    });

    it('fails on a workflow not active, or past maxDepth — S-145', async () => {
      const missing = await w.settled(
        await w.start(
          workflowText('Orfao', '  sub: { action: workflow.run, workflow: Ninguem }\n'),
        ),
        'failed',
      );
      expect(missing.steps[0]?.error).toMatchObject({ kind: 'definitionChanged' });

      await w.activate(
        CHILD.replace(
          'trigger: { on: manual }',
          'trigger: { on: manual }\nlimits: { maxDepth: 1 }',
        ),
      );
      const deep = await w.settled(
        await w.start(
          workflowText(
            'Fundo',
            '  sub:\n    action: workflow.run\n    workflow: Filho\n    inputs: { alvo: x }\n',
          ),
        ),
        'failed',
      );
      expect(deep.steps[0]?.error).toMatchObject({
        kind: 'limitExceeded',
        params: { limit: 'depth' },
      });
    });
  });
});
