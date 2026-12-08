import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { sql } from 'drizzle-orm';

import { DrizzleDecisionRepository } from '@adapter/outbound/persistence/decision/drizzle-decision.repository';
import { Decision } from '@domain/decision';
import type { DecisionAnswer } from '@domain/decision';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import {
  DECISION_NOW,
  DECISION_OWNER,
  DECISION_STRANGER,
  aDecision,
  anOption,
  aQuestion,
  recommending,
} from '../../../../../support/builders/decision.builder';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';

const MINUTE = 60_000;
const pick = (option: string): DecisionAnswer[] => [
  { questionId: 'q1', selected: [option], text: null, other: null },
];

/** An id that sorts by its number, like the ULIDs the domain mints. */
const idOf = (n: number) => `01J0DEC00000000000000${String(n).padStart(5, '0')}`;

/**
 * `decisions` against a real PostgreSQL (plan 31, B-05): what is written reads back the same, the
 * same key opens once, and a change goes through `status = 'open'` — the first of two answers wins
 * even when both are in flight at once (S-22).
 */
describe('DrizzleDecisionRepository', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  afterEach(async () => {
    await connection.db.execute(sql`TRUNCATE TABLE "decisions"`);
  });

  const build = () => new DrizzleDecisionRepository(aPersistenceContext(connection.db));

  it('reads back what it wrote: questions, recommendation, evidence, source, blocks, deadline — S-20', async () => {
    const repository = build();
    const decision = aDecision(idOf(1), {
      sourceRef: { runId: 'run-1', step: 'review' },
      context: '## why',
      evidence: [{ kind: 'session', ref: 'ses-1' }],
      deadline: new Date(DECISION_NOW.getTime() + MINUTE),
      onDeadline: 'recommended',
      questions: [
        aQuestion('single', {
          options: [anOption('a', { needsText: true, prefill: 'retry' }), anOption('b')],
          allowOther: true,
          recommendation: recommending({ option: 'b' }),
        }),
      ],
    });

    expect((await repository.open(decision)).created).toBe(true);
    expect((await repository.find(decision.id))?.snapshot()).toEqual(decision.snapshot());
    expect(await repository.find('missing')).toBeNull();
  });

  it('opens once by key — also two openings at once — S-21', async () => {
    const repository = build();

    const [first, second] = await Promise.all([
      repository.open(aDecision(idOf(1))),
      repository.open(aDecision(idOf(2))),
    ]);

    expect([first.created, second.created].sort()).toEqual([false, true]);
    expect(first.decision.id).toBe(second.decision.id);
    expect((await repository.open(aDecision(idOf(3), { userId: DECISION_STRANGER }))).created).toBe(
      true,
    );
  });

  it('lets the first of two answers in flight win, and reads the winner to the second — S-22', async () => {
    const repository = build();
    const decision = aDecision(idOf(1));
    await repository.open(decision);
    const at = new Date(DECISION_NOW.getTime() + 1_000);

    const outcomes = await Promise.all([
      repository.settle(
        decision.answer(pick('a'), { author: 'user', from: 'web', deviceId: null, at }),
      ),
      repository.settle(
        decision.answer(pick('b'), { author: 'user', from: 'mobile', deviceId: 'dev-1', at }),
      ),
    ]);

    expect(outcomes.filter((outcome) => outcome.won)).toHaveLength(1);
    const winner = outcomes.find((outcome) => outcome.won)?.decision.snapshot().answer;
    for (const outcome of outcomes) {
      expect(outcome.decision.snapshot().answer).toEqual(winner);
    }
  });

  it('keeps an end against a later change, and the deadline against an answer — S-24', async () => {
    const repository = build();
    const decision = aDecision(idOf(1));
    await repository.open(decision);
    const later = new Date(DECISION_NOW.getTime() + MINUTE);

    expect((await repository.settle(decision.close('cancelled', 'skipped', later))).won).toBe(true);
    const late = await repository.settle(
      decision.answer(pick('a'), { author: 'user', from: 'web', deviceId: null, at: later }),
    );

    expect(late.won).toBe(false);
    expect(late.decision.snapshot()).toMatchObject({
      status: 'cancelled',
      closedReason: 'skipped',
      closedAt: later,
    });
    expect((await repository.settle(aDecision(idOf(9)).close('superseded', null, later))).won).toBe(
      false,
    );
  });

  it('lists the open ones of the owner, and pages the closed ones newest first', async () => {
    const repository = build();
    for (let n = 1; n <= 5; n += 1) {
      await repository.open(aDecision(idOf(n), { idempotencyKey: `k${String(n)}` }));
    }
    await repository.open(aDecision(idOf(6), { idempotencyKey: 'k6', userId: DECISION_STRANGER }));
    for (let n = 1; n <= 3; n += 1) {
      const stored = await repository.find(idOf(n));
      await repository.settle(
        (stored as Decision).close(
          'cancelled',
          null,
          new Date(DECISION_NOW.getTime() + n * MINUTE),
        ),
      );
    }

    expect((await repository.openOf(DECISION_OWNER)).map((one) => one.id)).toEqual([
      idOf(4),
      idOf(5),
    ]);
    const first = await repository.recentOf(DECISION_OWNER, null, 2);
    const second = await repository.recentOf(DECISION_OWNER, first.nextCursor, 2);

    expect(first.decisions.map((one) => one.id)).toEqual([idOf(3), idOf(2)]);
    expect(first.nextCursor).toMatch(/^\d+\.01J0DEC/);
    expect(second.decisions.map((one) => one.id)).toEqual([idOf(1)]);
    expect(second.nextCursor).toBeNull();
  });

  it('stamps "seen" once, and only for the owner — S-35', async () => {
    const repository = build();
    await repository.open(aDecision(idOf(1)));

    await repository.markSeen(DECISION_STRANGER, idOf(1), DECISION_NOW);
    expect((await repository.find(idOf(1)))?.snapshot().seenAt).toBeNull();
    await repository.markSeen(DECISION_OWNER, idOf(1), DECISION_NOW);
    await repository.markSeen(DECISION_OWNER, idOf(1), new Date(DECISION_NOW.getTime() + MINUTE));
    expect((await repository.find(idOf(1)))?.snapshot().seenAt).toEqual(DECISION_NOW);
  });

  it('finds the open ones past their deadline, those down for a reminder, and records a step once — S-64', async () => {
    const repository = build();
    const deadline = new Date(DECISION_NOW.getTime() + MINUTE);
    await repository.open(
      aDecision(idOf(1), { idempotencyKey: 'a', deadline, onDeadline: 'stop' }),
    );
    await repository.open(aDecision(idOf(2), { idempotencyKey: 'b', blocks: null }));
    await repository.open(aDecision(idOf(3), { idempotencyKey: 'c' }));
    await repository.markSeen(DECISION_OWNER, idOf(3), DECISION_NOW);

    expect(await repository.dueAt(DECISION_NOW, 10)).toEqual([]);
    expect((await repository.dueAt(deadline, 10)).map((one) => one.id)).toEqual([idOf(1)]);
    expect((await repository.remindable(3, 10)).map((one) => one.id)).toEqual([idOf(1)]);

    const both = await Promise.all([
      repository.recordReminder(idOf(1), 0, 1),
      repository.recordReminder(idOf(1), 0, 1),
    ]);
    expect(both.filter(Boolean)).toHaveLength(1);
    expect((await repository.find(idOf(1)))?.snapshot().remindersSent).toBe(1);
    expect(await repository.remindable(1, 10)).toEqual([]);
  });

  it('removes what closed before the cutoff, never an open one nor one of a run — S-23', async () => {
    const repository = build();
    const closedAt = new Date(DECISION_NOW.getTime() + MINUTE);
    await repository.open(aDecision(idOf(1), { idempotencyKey: 'a' }));
    await repository.open(aDecision(idOf(2), { idempotencyKey: 'b', sourceRef: { runId: 'r' } }));
    await repository.open(aDecision(idOf(3), { idempotencyKey: 'c', sourceRef: { step: 's' } }));
    await repository.open(aDecision(idOf(4), { idempotencyKey: 'd' }));
    for (const id of [idOf(1), idOf(2), idOf(3)]) {
      await repository.settle(
        ((await repository.find(id)) as Decision).close('cancelled', null, closedAt),
      );
    }

    expect(await repository.purgeClosedBefore(closedAt)).toBe(0);
    expect(await repository.purgeClosedBefore(new Date(closedAt.getTime() + 1))).toBe(2);
    expect(await repository.find(idOf(2))).not.toBeNull();
    expect(await repository.find(idOf(4))).not.toBeNull();
  });

  it('refuses a row whose instant contradicts its status', async () => {
    await expect(
      connection.db.execute(
        sql`INSERT INTO decisions (id, user_id, idempotency_key, source, title, questions, evidence, status, answer, created_at)
            VALUES ('x', 'u', 'k', 'explicit', 't', '[]', '[]', 'answered', '[]', now())`,
      ),
    ).rejects.toMatchObject({ cause: { constraint: 'decisions_closed_has_instant' } });
  });

  it('keeps a decision of an imported run out of the box, its deadline and its reminders — plan 33, S-100, S-101', async () => {
    const repository = build();
    await connection.db.execute(sql`
      INSERT INTO "decisions" ("id", "user_id", "idempotency_key", "source", "source_ref", "title", "questions",
        "evidence", "blocks", "deadline", "status", "answer", "created_at", "origin")
      VALUES ('imported-1', ${DECISION_OWNER}, 'import:r:0', 'workflow', '{"runId":"r"}', 'Open there', '[]', '[]',
        'run', ${new Date(DECISION_NOW.getTime() - MINUTE)}, 'open', '[]', ${DECISION_NOW}, 'imported')`);
    const owner = (await repository.find('imported-1'))?.userId;

    expect((await repository.find('imported-1'))?.isImported).toBe(true);
    expect(
      (await repository.openOf(owner as NonNullable<typeof owner>)).map((d) => d.id),
    ).not.toContain('imported-1');
    expect(
      (await repository.dueAt(new Date(DECISION_NOW.getTime() + MINUTE), 100)).map((d) => d.id),
    ).not.toContain('imported-1');
    expect((await repository.remindable(5, 100)).map((d) => d.id)).not.toContain('imported-1');
  });
});
