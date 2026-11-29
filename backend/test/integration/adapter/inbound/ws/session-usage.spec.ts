import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';
import type { Envelope } from '@remote-claude/contracts';

import { QUERY_FACTORY } from '@adapter/outbound/engines/claude/query.factory';
import type { QueryFactory } from '@adapter/outbound/engines/claude/query.factory';
import { TRANSCRIPT_SDK } from '@adapter/outbound/engines/claude/transcript-sdk';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { scriptedSdk } from '../../../../fakes/agent-sdk/scripted-query';
import type { ScriptOptions } from '../../../../fakes/agent-sdk/scripted-query';
import { ScriptedTranscripts } from '../../../../fakes/agent-sdk/scripted-transcripts';
import { loadFixture } from '../../../../fakes/agent-sdk/fixture';
import { startPostgres } from '../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../support/containers/postgres';
import { startIdentityServer } from '../../../../support/identity/identity-server';
import type { IdentityServer } from '../../../../support/identity/identity-server';
import { startTestApp, SUBJECT, writeTestAllowlist } from '../../../../support/app/test-app';
import type { TestApp } from '../../../../support/app/test-app';
import { waitFor } from '../../../../support/app/wait-for';
import { commandFrame, TestSocket } from '../../../../support/app/ws-client';

/** A conversation begun in the editor: nobody here opened it, so no baseline of ours exists. */
const EDITOR = '2a2b2c2d-2e2f-4031-8233-343536373839';

/** The two results of `effort-turn`, whose running totals grow from the first to the second. */
const EFFORT = '[fixture:effort-turn] think harder';

/** One row of `usage_turns`, as a test reads it. */
type UsageRow = {
  readonly turn_id: string;
  readonly cost_usd: string | null;
  readonly cost_basis: string;
  readonly outcome: string;
  readonly user_id: string;
  readonly workspace_path: string;
  readonly conversation_id: string;
};

/** The `modelUsage` of text-turn's own result — what an appended result grows from. */
function textTurnModelUsage(): Record<string, Record<string, unknown>> {
  const result = loadFixture('text-turn').messages.find((message) => message.type === 'result');
  return structuredClone(
    (result as unknown as { modelUsage: Record<string, Record<string, unknown>> }).modelUsage,
  );
}

/**
 * A result of an error subtype that still carries a cost — the running total grown by [step]
 * cents and [step] × 10 output tokens of the main model over text-turn's.
 */
function costlyError(subtype: string, step: number): Record<string, unknown> {
  const modelUsage = textTurnModelUsage();
  const main = modelUsage['claude-opus-5[1m]'] as Record<string, number>;
  main['outputTokens'] = (main['outputTokens'] ?? 0) + step * 10;
  main['costUSD'] = (main['costUSD'] ?? 0) + step * 0.01;

  return {
    type: 'result',
    subtype,
    duration_ms: 100,
    duration_api_ms: 90,
    is_error: true,
    num_turns: 1,
    stop_reason: null,
    total_cost_usd: 0,
    usage: { input_tokens: 0, output_tokens: step * 10 },
    modelUsage,
    permission_denials: [],
    errors: [`${subtype} reached`],
    uuid: randomUUID(),
    session_id: 'scripted',
  };
}

/**
 * The usage of each turn captured through the real session stack (plan 16, B-07): the scripted
 * SDK's results go through the real runner and mapper, `StartSessionUseCase` hands them to the
 * `usage` module, and the rows land in a real PostgreSQL — while the client gets `turn.completed`
 * with the turn's own cost.
 */
describe('the usage of each turn of a live session — plan 16, B-07', () => {
  let database: DisposablePostgres;
  let identity: IdentityServer;
  let harness: TestApp;
  let root: string;
  let token: string;
  let script: ScriptOptions = { fixture: 'text-turn' };
  const store = new ScriptedTranscripts();
  const open: TestSocket[] = [];

  beforeAll(async () => {
    database = await startPostgres();
    identity = await startIdentityServer();
    const allowlist = writeTestAllowlist([SUBJECT]);
    root = allowlist.root;
    store.add({ sessionId: EDITOR, directory: root, cwd: root });

    const createQuery: QueryFactory = (params) =>
      scriptedSdk({ ...script, transcripts: store }).createQuery(params);
    harness = await startTestApp(
      database.url,
      identity,
      (builder) =>
        builder
          .overrideProvider(QUERY_FACTORY)
          .useValue(createQuery)
          .overrideProvider(TRANSCRIPT_SDK)
          .useValue({
            listSessions: (options: never) => store.listSessions(options),
            getSessionInfo: (id: string) => store.getSessionInfo(id),
            getSessionMessages: (id: string) => store.getSessionMessages(id),
          }),
      allowlist,
    );
    token = await identity.accessToken({ subject: SUBJECT });
  });

  afterAll(async () => {
    for (const socket of open) {
      socket.close();
    }
    await harness.close();
    await identity.stop();
    await database.stop();
  });

  beforeEach(() => {
    script = { fixture: 'text-turn' };
  });

  const db = (): PersistenceContext['db'] =>
    harness.app.get<PersistenceContext>(PERSISTENCE_CONTEXT).db;

  async function rowsOf(sessionId: string): Promise<UsageRow[]> {
    const result = await db().execute<UsageRow>(
      sql`SELECT turn_id, cost_usd::text AS cost_usd, cost_basis, outcome, user_id, workspace_path,
            conversation_id
          FROM usage_turns WHERE session_id = ${sessionId} ORDER BY recorded_at, turn_id`,
    );
    return result.rows;
  }

  const rowsCount = (sessionId: string, count: number): Promise<UsageRow[]> =>
    waitFor(
      `${String(count)} usage rows`,
      () => rowsOf(sessionId),
      (rows) => rows.length >= count,
      5_000,
    );

  async function connect(): Promise<TestSocket> {
    const socket = await TestSocket.open(harness.url);
    open.push(socket);
    socket.send(
      commandFrame('connection.authenticate', {
        token,
        locale: 'en',
        client: { kind: 'web', version: '0.0.0' },
      }),
    );
    await socket.next();
    return socket;
  }

  /** Every frame up to and including the [count]-th of [type]. */
  async function framesUntil(socket: TestSocket, type: string, count = 1): Promise<Envelope[]> {
    const frames: Envelope[] = [];
    let seen = 0;
    while (seen < count) {
      const frame = await socket.next();
      frames.push(frame);
      seen += frame.type === type ? 1 : 0;
    }
    return frames;
  }

  const completions = (frames: readonly Envelope[]): Record<string, unknown>[] =>
    frames.filter((frame) => frame.type === 'turn.completed').map((frame) => frame.payload ?? {});

  /** Starts a session — fresh, or resuming [resumeFrom] — and answers its id and its conversation. */
  async function start(
    socket: TestSocket,
    resumeFrom: string | null = null,
  ): Promise<{ sessionId: string; conversation: string }> {
    socket.send(
      commandFrame('session.start', {
        workspacePath: root,
        ...(resumeFrom === null ? {} : { resumeFrom: { engine: 'claude', id: resumeFrom } }),
      }),
    );
    const [started] = (await framesUntil(socket, 'session.started')).slice(-1);
    const payload = started?.payload ?? {};
    return {
      sessionId: String(payload['sessionId']),
      conversation: String((payload['conversation'] as { id: string }).id),
    };
  }

  function prompt(socket: TestSocket, sessionId: string, text: string): void {
    socket.send(commandFrame('session.prompt', { sessionId, text }));
  }

  async function close(socket: TestSocket, sessionId: string): Promise<void> {
    socket.send(commandFrame('session.close', { sessionId }));
    await framesUntil(socket, 'session.closed');
  }

  it('publishes and records only the second turn’s own cost, never the running total — S-20', async () => {
    const socket = await connect();
    const { sessionId } = await start(socket);

    prompt(socket, sessionId, EFFORT);
    const [first, second] = completions(await framesUntil(socket, 'turn.completed', 2));
    const rows = await rowsCount(sessionId, 2);

    expect(first?.['costUsd']).toBe('0.074074');
    expect(second?.['costUsd']).toBe('0.187831');
    expect(rows.map((row) => [row.turn_id, row.cost_usd, row.cost_basis])).toEqual(
      expect.arrayContaining([
        [first?.['turnId'], '0.074073500', 'exact'],
        [second?.['turnId'], '0.187831000', 'exact'],
      ]),
    );
    expect(rows[0]).toMatchObject({ user_id: SUBJECT, workspace_path: root, outcome: 'completed' });

    await close(socket, sessionId);
  });

  it('charges the first turn of a resume in place only what it added to the kept baseline — S-21', async () => {
    const socket = await connect();
    const fresh = await start(socket);
    prompt(socket, fresh.sessionId, 'the first turn');
    await framesUntil(socket, 'turn.completed');
    await rowsCount(fresh.sessionId, 1);
    await close(socket, fresh.sessionId);

    const resumed = await start(socket, fresh.conversation);
    prompt(socket, resumed.sessionId, EFFORT);
    const [first] = completions(await framesUntil(socket, 'turn.completed', 2));
    const rows = await rowsCount(resumed.sessionId, 2);

    expect(resumed.conversation).toBe(fresh.conversation);
    expect(first?.['costUsd']).toBe('0.016700');
    expect(rows.find((row) => row.turn_id === first?.['turnId'])).toMatchObject({
      cost_usd: '0.016699500',
      cost_basis: 'exact',
      conversation_id: fresh.conversation,
    });

    await close(socket, resumed.sessionId);
  });

  it('records the first turn of a fork of a conversation begun elsewhere with no cost — S-22', async () => {
    const socket = await connect();
    const fork = await start(socket, EDITOR);

    prompt(socket, fork.sessionId, EFFORT);
    const [first, second] = completions(await framesUntil(socket, 'turn.completed', 2));
    const rows = await rowsCount(fork.sessionId, 2);

    expect(fork.conversation).not.toBe(EDITOR);
    expect(first).not.toHaveProperty('costUsd');
    expect(second?.['costUsd']).toBe('0.187831');
    expect(rows.find((row) => row.turn_id === first?.['turnId'])).toMatchObject({
      cost_usd: null,
      cost_basis: 'baselineUnknown',
    });
    expect(rows.find((row) => row.turn_id === second?.['turnId'])).toMatchObject({
      cost_usd: '0.187831000',
      cost_basis: 'exact',
    });

    await close(socket, fork.sessionId);
  });

  it('records a turn that ended in an error with its cost and its outcome — S-23', async () => {
    script = {
      fixture: 'text-turn',
      extraMessages: [
        costlyError('error_max_budget_usd', 1),
        costlyError('error_max_turns', 2),
        costlyError('error_during_execution', 3),
      ],
    };
    const socket = await connect();
    const { sessionId } = await start(socket);

    prompt(socket, sessionId, 'spend it all');
    await framesUntil(socket, 'turn.completed', 4);
    const rows = await rowsCount(sessionId, 4);

    expect(
      rows
        .filter((row) => row.outcome !== 'completed')
        .map((row) => [row.outcome, row.cost_usd, row.cost_basis])
        .sort(),
    ).toEqual([
      ['budgetExceeded', '0.010000000', 'exact'],
      ['failed', '0.010000000', 'exact'],
      ['limitReached', '0.010000000', 'exact'],
    ]);

    await close(socket, sessionId);
  });

  it('records nothing for a subprocess that dies before any result — S-24', async () => {
    script = { fixture: 'text-turn', failWith: new Error('the subprocess died') };
    const socket = await connect();
    const { sessionId } = await start(socket);

    prompt(socket, sessionId, 'never answered');
    await framesUntil(socket, 'session.closed');

    expect(await rowsOf(sessionId)).toEqual([]);
    expect(
      harness.log.lines.filter(
        (line) => line['op'] === 'usage.record' && line['sessionId'] === sessionId,
      ),
    ).toEqual([]);
  });

  it('still completes the turn when the usage cannot be written, and logs it — S-25', async () => {
    const socket = await connect();
    const { sessionId } = await start(socket);
    await db().execute(sql`ALTER TABLE usage_turns RENAME TO usage_turns_away`);

    try {
      prompt(socket, sessionId, 'write it somewhere');
      const [completed] = completions(await framesUntil(socket, 'turn.completed'));

      const failures = await waitFor(
        'the failure logged',
        () =>
          Promise.resolve(
            harness.log.lines.filter(
              (line) => line['op'] === 'usage.record' && line.level === 'error',
            ),
          ),
        (lines) => lines.some((line) => line['turnId'] === completed?.['turnId']),
      );
      expect(failures.find((line) => line['turnId'] === completed?.['turnId'])).toMatchObject({
        sessionId,
        engine: 'claude',
      });
    } finally {
      await db().execute(sql`ALTER TABLE usage_turns_away RENAME TO usage_turns`);
    }

    prompt(socket, sessionId, 'and the session goes on');
    await framesUntil(socket, 'turn.completed');
    await close(socket, sessionId);
  });

  it('logs ids, models, counts and cost of a turn — never what it said — S-26', async () => {
    const secret = `the password is ${randomUUID()}`;
    const socket = await connect();
    const { sessionId } = await start(socket);

    prompt(socket, sessionId, secret);
    const [completed] = completions(await framesUntil(socket, 'turn.completed'));
    await rowsCount(sessionId, 1);
    const usageLines = harness.log.lines.filter((line) => String(line['op']).startsWith('usage.'));
    const recording = usageLines.find(
      (line) =>
        line['op'] === 'usage.record' &&
        line['turnId'] === completed?.['turnId'] &&
        'costUsd' in line,
    );

    expect(recording).toMatchObject({
      sessionId,
      engine: 'claude',
      costBasis: 'exact',
      costUsd: '0.057374',
      models: expect.arrayContaining(['claude-opus-5[1m]']),
      tokens: expect.any(Number),
    });
    expect(JSON.stringify(usageLines)).not.toContain(secret);

    await close(socket, sessionId);
  });

  it('keeps a rate-limit reading without publishing a status for it — S-54, S-59', async () => {
    await db().execute(sql`TRUNCATE TABLE claude_rate_limits`);
    const socket = await connect();
    const { sessionId } = await start(socket);

    prompt(socket, sessionId, 'how much is left?');
    const frames = await framesUntil(socket, 'turn.completed');
    const statuses = frames
      .filter((frame) => frame.type === 'session.statusChanged')
      .map((frame) => frame.payload?.['status']);

    expect(statuses).not.toContain('idle');
    const kept = await waitFor(
      'the reading kept',
      async () =>
        (
          await db().execute<{ kind: string; status: string }>(
            sql`SELECT kind, status FROM claude_rate_limits`,
          )
        ).rows,
      (rows) => rows.length > 0,
    );
    expect(kept).toEqual([{ kind: 'five_hour', status: 'allowed' }]);

    await close(socket, sessionId);
  });
});
