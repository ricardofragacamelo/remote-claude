import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { DrizzleUserAddressBook } from '@adapter/outbound/persistence/mail/drizzle-user-address-book';
import { DrizzleWorkflowDeliveries } from '@adapter/outbound/persistence/workflow/drizzle-workflow-deliveries';
import { DrizzleWorkflowRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow.repository';
import { DrizzleWorkflowRunRepository } from '@adapter/outbound/persistence/workflow/drizzle-workflow-run.repository';
import type { DeliveryKey } from '@application/workflow';
import { addressDigest } from '@domain/mail';
import { openDatabase } from '@infra/database/connection';
import type { DatabaseConnection } from '@infra/database/connection';
import { migrate } from '@infra/database/migrator';
import {
  WORKFLOW_NOW,
  WORKFLOW_OWNER,
  aRun,
  aVersion,
  anId,
} from '../../../../../support/builders/workflow.builder';
import { startPostgres } from '../../../../../support/containers/postgres';
import type { DisposablePostgres } from '../../../../../support/containers/postgres';
import { aPersistenceContext } from '../../../../../support/fakes/persistence-context';
import { RecordingLogger } from '../../../../../support/fakes/recording-logger';

const later = (ms: number) => new Date(WORKFLOW_NOW.getTime() + ms);

/** The tables of the mail of plan 37 (B-04, B-06), against a real PostgreSQL. */
describe('the mail in the database — plan 37, F1', () => {
  let database: DisposablePostgres;
  let connection: DatabaseConnection;
  let book: DrizzleUserAddressBook;
  let deliveries: DrizzleWorkflowDeliveries;
  let workflows: DrizzleWorkflowRepository;
  let runId: string;
  const log = new RecordingLogger();

  beforeAll(async () => {
    database = await startPostgres();
    connection = openDatabase(database.url);
    await migrate(connection.pool);
    book = new DrizzleUserAddressBook(aPersistenceContext(connection.db, { logger: log.logger }));
    deliveries = new DrizzleWorkflowDeliveries(aPersistenceContext(connection.db));
    workflows = new DrizzleWorkflowRepository(aPersistenceContext(connection.db));
    const workflow = await workflows.create(
      { id: anId(), userId: WORKFLOW_OWNER, name: 'Mandar' },
      aVersion(),
    );
    const run = aRun(workflow.id, workflow.latest.id);
    await new DrizzleWorkflowRunRepository(aPersistenceContext(connection.db)).create(run, null);
    runId = run.id;
  });

  afterAll(async () => {
    await connection.pool.end();
    await database.stop();
  });

  describe('user_mail_addresses — B-04', () => {
    it('keeps the first address verified by the provider — S-05', async () => {
      expect(await book.record('auth|first', 'first@example.com', WORKFLOW_NOW)).toBe('recorded');
      expect(await book.current('auth|first')).toEqual({
        address: 'first@example.com',
        verifiedBy: 'identity-provider',
        firstSeenAt: WORKFLOW_NOW,
        lastSeenAt: WORKFLOW_NOW,
        lastTestAt: null,
      });
    });

    it('says no address for a user it never saw — S-10', async () => {
      expect(await book.current('auth|never')).toBeNull();
      await book.tested('auth|never', WORKFLOW_NOW);
      expect(await book.current('auth|never')).toBeNull();
    });

    it('takes the address of the newest token, whatever order two arrive in — S-07, S-08', async () => {
      await Promise.all([
        book.record('auth|racing', 'newer@example.com', later(2_000)),
        book.record('auth|racing', 'older@example.com', later(1_000)),
      ]);
      expect((await book.current('auth|racing'))?.address).toBe('newer@example.com');
      expect(await book.record('auth|racing', 'oldest@example.com', WORKFLOW_NOW)).toBe('stale');

      await book.record('auth|racing', 'newer@example.com', later(3_000));
      expect(await book.current('auth|racing')).toMatchObject({
        firstSeenAt: later(2_000),
        lastSeenAt: later(3_000),
      });
      await book.record('auth|racing', 'moved@example.com', later(4_000));
      expect(await book.current('auth|racing')).toMatchObject({
        address: 'moved@example.com',
        firstSeenAt: later(4_000),
      });
    });

    it('keeps when the user last tested, and logs a digest, never the address — S-09', async () => {
      await book.tested('auth|first', later(5_000));
      expect((await book.current('auth|first'))?.lastTestAt).toEqual(later(5_000));
      expect(log.withOp('mail.address.record')[0]).toMatchObject({
        userId: 'auth|first',
        address: addressDigest('first@example.com'),
      });
      expect(JSON.stringify(log.lines)).not.toContain('first@example.com');
    });
  });

  describe('workflow_deliveries — B-06', () => {
    const key = (overrides: Partial<DeliveryKey> = {}): DeliveryKey => ({
      runId,
      item: null,
      step: 'mail',
      visit: 1,
      channel: 'mail',
      ...overrides,
    });
    const begin = (of: DeliveryKey, claimedBy = 'process-1') =>
      deliveries.begin({
        id: anId(),
        key: of,
        reference: `<${anId()}@example.com>`,
        claimedBy,
        at: WORKFLOW_NOW,
      });

    it('writes one delivery per key, a step outside a loop included — S-28, S-31', async () => {
      const [a, b] = await Promise.all([begin(key()), begin(key(), 'process-2')]);
      expect([a.created, b.created].sort()).toEqual([false, true]);
      expect(a.delivery.id).toBe(b.delivery.id);
      expect(a.delivery).toMatchObject({
        status: 'sending',
        resendCount: 0,
        attempts: 0,
        key: key(),
      });

      const next = await begin(key({ visit: 2 }));
      const batch = await begin(key({ item: 3 }));
      expect([next.created, batch.created]).toEqual([true, true]);
      expect((await begin(key({ item: 3 }))).delivery.id).toBe(batch.delivery.id);
    });

    it('lets one of two processes take the resend of an uncertain one — S-127', async () => {
      const { delivery } = await begin(key({ step: 'left' }), 'gone');
      const claims = await Promise.all([
        deliveries.claimResend(delivery.id, 'process-a', WORKFLOW_NOW),
        deliveries.claimResend(delivery.id, 'process-b', WORKFLOW_NOW),
      ]);
      expect(claims.filter(Boolean)).toHaveLength(1);
      expect(await deliveries.read(delivery.id)).toMatchObject({ resendCount: 1 });
      expect(await deliveries.claimResend(delivery.id, 'process-c', WORKFLOW_NOW)).toBe(false);
    });

    it('ends sent or failed, and reopens only a failed one — S-33', async () => {
      const { delivery } = await begin(key({ step: 'retried' }));
      expect(await deliveries.reopen(delivery.id, 'p', WORKFLOW_NOW)).toBe(false);
      await deliveries.finish(delivery.id, {
        status: 'failed',
        outcome: 'unreachable',
        attempts: 3,
        at: later(1),
      });
      expect(await deliveries.read(delivery.id)).toMatchObject({
        status: 'failed',
        outcome: 'unreachable',
        attempts: 3,
      });

      expect(await deliveries.reopen(delivery.id, 'p2', later(2))).toBe(true);
      expect(await deliveries.read(delivery.id)).toMatchObject({
        status: 'sending',
        outcome: null,
        claimedBy: 'p2',
      });
      await deliveries.finish(delivery.id, {
        status: 'sent',
        outcome: 'accepted',
        attempts: 1,
        at: later(3),
      });
      expect(await deliveries.read(delivery.id)).toMatchObject({ status: 'sent', attempts: 3 });
      expect(await deliveries.read('none')).toBeNull();
    });

    it('keeps the answer of a sent webhook, and none for a mail — plan 37, D-39, S-64', async () => {
      const { delivery } = await begin(key({ step: 'hook', channel: 'webhook' }));
      const answer = { status: 200, ok: true, body: '{"build":7}' };
      await deliveries.finish(delivery.id, {
        status: 'sent',
        outcome: 'accepted',
        attempts: 1,
        at: later(1),
        answer,
      });
      const mail = (await begin(key({ step: 'mail-answer' }))).delivery;

      expect(await deliveries.read(delivery.id)).toMatchObject({ status: 'sent', answer });
      expect((await deliveries.read(mail.id))?.answer).toBeNull();
    });

    it('refuses a channel, a status or a resend count it does not know', async () => {
      const query = (sql: string) => connection.pool.query(sql);
      await expect(query(`UPDATE workflow_deliveries SET channel = 'fax'`)).rejects.toThrow(
        /workflow_deliveries_channel_known/,
      );
      await expect(query(`UPDATE workflow_deliveries SET status = 'lost'`)).rejects.toThrow(
        /workflow_deliveries_status_known/,
      );
      await expect(query(`UPDATE workflow_deliveries SET resend_count = 2`)).rejects.toThrow(
        /workflow_deliveries_resend_once/,
      );
    });
  });

  describe('the language of an activation — D-28', () => {
    it('is kept with the activation, and read with the workflow that is on', async () => {
      const workflow = await workflows.create(
        { id: anId(), userId: WORKFLOW_OWNER, name: 'Idioma' },
        aVersion(),
      );
      await workflows.activate(workflow.id, {
        id: anId(),
        version: 1,
        contentHash: workflow.latest.contentHash,
        activatedAt: WORKFLOW_NOW,
        activatedBy: WORKFLOW_OWNER,
        locale: 'pt-BR',
      });
      expect((await workflows.activeWorkflow(workflow.id))?.locale).toBe('pt-BR');
      expect(
        (await workflows.activeWorkflows()).find((active) => active.id === workflow.id)?.locale,
      ).toBe('pt-BR');
    });
  });
});
