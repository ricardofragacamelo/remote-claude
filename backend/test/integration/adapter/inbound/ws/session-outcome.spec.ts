import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import type { Envelope } from '@remote-claude/contracts';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';
import { waitFor } from '../../../../support/app/wait-for';

type Line = Record<string, unknown> & {
  readonly tool_use_id: string | null;
  readonly decision: string;
  readonly outcome: string | null;
  readonly duration_ms: string | null;
  readonly exit_code: number | null;
  readonly input: unknown;
  readonly user_id: string;
  readonly ip: string | null;
  readonly workspace_path: string | null;
  readonly engine: string | null;
  readonly conversation_id: string | null;
  readonly prompt_id: string | null;
  readonly tracks_outcome: boolean | null;
};

/**
 * The outcome and the link of each invocation, through a real turn of the fake SDK replaying what
 * the spike of plan 14 recorded (B-01): which hook fires in each case is the recording's, and what
 * the trail keeps is the product's — S-06…S-13, S-18, S-19, S-21, S-24.
 */
describe.each([['outcome-turn' as const], ['outcome-refused-turn' as const]])(
  'the outcome of each invocation of %s',
  (fixture) => {
    let database: DisposablePostgres;
    let identity: IdentityServer;
    let harness: TestApp;
    let connection: DatabaseConnection;
    let root: string;
    const open: TestSocket[] = [];

    beforeAll(async () => {
      database = await startPostgres();
      identity = await startIdentityServer();
      connection = openDatabase(database.url);
      const allowlist = writeTestAllowlist([SUBJECT]);
      root = allowlist.root;
      const scripted = scriptedSdk({ fixture });

      harness = await startTestApp(
        database.url,
        identity,
        (builder) => builder.overrideProvider(QUERY_FACTORY).useValue(scripted.createQuery),
        allowlist,
      );
    });

    afterAll(async () => {
      for (const socket of open) {
        socket.close();
      }
      await harness.close();
      await connection.pool.end();
      await identity.stop();
      await database.stop();
    });

    async function connect(): Promise<TestSocket> {
      const socket = await TestSocket.open(harness.url);
      open.push(socket);
      socket.send(
        commandFrame('connection.authenticate', {
          token: await identity.accessToken({ subject: SUBJECT }),
          locale: 'en',
          client: { kind: 'web', version: '0.0.0' },
        }),
      );
      await socket.next();
      return socket;
    }

    /** Every frame until `type`, answering each question as `answer` says. */
    async function runTurn(
      socket: TestSocket,
      answer: (command: string) => 'allow' | 'deny',
    ): Promise<void> {
      for (let taken = 0; taken < 600; taken += 1) {
        const frame: Envelope = await socket.next();
        if (frame.type === 'permission.requested') {
          const payload = frame.payload as { requestId: string; subject?: { command?: string } };
          socket.send(
            commandFrame('permission.resolve', {
              requestId: payload.requestId,
              decision: answer(JSON.stringify(frame.payload)),
              scope: 'once',
              ...(answer(JSON.stringify(frame.payload)) === 'deny' ? { reason: 'no' } : {}),
            }),
          );
        }
        if (frame.type === 'turn.completed') {
          return;
        }
      }
      throw new Error('the turn never completed');
    }

    async function lines(sessionId: string): Promise<Line[]> {
      const rows = await connection.db.execute<Line>(
        sql`SELECT "tool_use_id", "decision", "outcome", "duration_ms"::text AS "duration_ms", "exit_code",
                 "input", "user_id", "ip", "workspace_path", "engine", "conversation_id", "prompt_id",
                 "tracks_outcome"
            FROM "audit_entries" WHERE "session_id" = ${sessionId} ORDER BY "seq"`,
      );
      return rows.rows;
    }

    async function aTurn(answer: (command: string) => 'allow' | 'deny'): Promise<string> {
      const socket = await connect();
      socket.send(commandFrame('session.start', { workspacePath: root }));
      let sessionId = '';
      for (let taken = 0; taken < 50 && sessionId === ''; taken += 1) {
        const frame = await socket.next();
        if (frame.type === 'session.started') {
          sessionId = String(frame.payload?.['sessionId']);
        }
      }
      socket.send(commandFrame('session.prompt', { sessionId, text: 'do the work' }));
      await runTurn(socket, answer);
      return sessionId;
    }

    it('records the folder, the conversation and the turn with every line, and marks the recorded ones — S-21', async () => {
      const sessionId = await aTurn(() => 'allow');
      const recorded = (await lines(sessionId)).filter((line) => line.decision === 'recorded');

      expect(recorded.length).toBeGreaterThan(0);
      for (const line of recorded) {
        expect(line).toMatchObject({
          workspace_path: root,
          engine: 'claude',
          tracks_outcome: true,
          ip: null,
        });
        expect(line.conversation_id).toEqual(expect.any(String));
        expect(line.prompt_id).toEqual(expect.any(String));
      }
    });

    if (fixture === 'outcome-turn') {
      it('writes succeeded and failed with the duration and the exit code, never the output — S-06, S-07, S-09, S-10', async () => {
        const sessionId = await aTurn(() => 'allow');
        const concluded = await waitFor(
          'every outcome on the trail',
          async () => (await lines(sessionId)).filter((line) => line.decision === 'concluded'),
          (rows) => rows.length === 3,
          5_000,
        );

        expect(concluded.map((line) => [line.outcome, line.exit_code])).toEqual([
          ['succeeded', null],
          ['failed', 3],
          ['failed', null],
        ]);
        expect(concluded.every((line) => line.duration_ms !== null)).toBe(true);
        expect(concluded.every((line) => JSON.stringify(line.input) === '{}')).toBe(true);
        // The error of a failed Read names the file, and the error of a shell is its stderr: neither
        // reaches the trail, nor a line the trail logs — the conversation's own stream carries the
        // result to whoever watches the session, and that is not the trail (S-10).
        const everything = JSON.stringify(await lines(sessionId));
        expect(everything).not.toContain('File does not exist');
        const trailLines = harness.log.lines.filter(
          (line) =>
            String(line['op'] ?? '').startsWith('audit') ||
            String(line['operation'] ?? '').startsWith('audit'),
        );
        expect(trailLines.length).toBeGreaterThan(0);
        expect(JSON.stringify(trailLines)).not.toContain('File does not exist');
      });

      it('the decision answered from the web carries the address of the connection — S-24', async () => {
        const sessionId = await aTurn(() => 'allow');
        const decided = await waitFor(
          'the decision on the trail',
          async () => (await lines(sessionId)).filter((line) => line.decision === 'allowed'),
          (rows) => rows.length === 1,
          5_000,
        );

        expect(decided[0]?.ip).toMatch(/^(127\.0\.0\.1|::1)$/);
        expect(decided[0]?.workspace_path).toBe(root);
      });
    }

    if (fixture === 'outcome-refused-turn') {
      it("the project's deny ends the invocation refused; the one canUseTool denied gets no outcome — S-19, D-16", async () => {
        const sessionId = await aTurn(() => 'deny');
        const all = await waitFor(
          'the refusal on the trail',
          () => lines(sessionId),
          (rows) => rows.some((line) => line.outcome === 'refused'),
          5_000,
        );
        const refused = all.filter((line) => line.outcome === 'refused');
        const denied = all.find((line) => line.decision === 'denied');

        expect(refused).toHaveLength(1);
        expect(denied).toBeDefined();
        expect(
          all.filter(
            (line) => line.decision === 'concluded' && line.tool_use_id === denied?.tool_use_id,
          ),
        ).toEqual([]);
      });
    }
  },
);
