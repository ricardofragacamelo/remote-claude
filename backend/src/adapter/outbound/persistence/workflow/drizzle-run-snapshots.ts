import { createGunzip } from 'node:zlib';
import { pipeline, Readable } from 'node:stream';

import { Inject, Injectable } from '@nestjs/common';
import { and, asc, eq, sql } from 'drizzle-orm';

import type {
  OpenRunSnapshot,
  RunExportHead,
  RunSnapshot,
  RunSnapshots,
} from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { workflowRunLogs, workflowRuns, workflowVersions } from '@infra/database/schema';
import { describedBy, runLogged } from '../query-logging';
import { assembleRun } from './run-rows';
import type { Transaction } from './run-rows';

/** How much of a compressed log one query reads — a log is never whole in memory (S-22). */
export const LOG_CHUNK_BYTES = 1_048_576;

/**
 * The snapshots of runs an export reads (plan 33, B-05): the run, its timeline, its remediations, the
 * text of its version and its logs, in **one** read-only `repeatable read` transaction held open until
 * the export closes it — a transition written meanwhile is seen whole or not at all (S-09), and a run
 * the retention removes meanwhile is still read whole (S-54). Only the owner's: somebody else's run is
 * `null`, as one that does not exist (S-07). A log is read a megabyte of its compressed bytes at a
 * time and inflated as it goes.
 */
@Injectable()
export class DrizzleRunSnapshots implements RunSnapshots {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  open(runId: string, userId: string): Promise<OpenRunSnapshot | null> {
    return new Promise((resolve, reject) => {
      let release = (): void => undefined;
      const released = new Promise<void>((done) => {
        release = done;
      });
      let answered = false;
      const transaction: Promise<void> = this.context.db.transaction(
        async (tx) => {
          const snapshot = await this.read(tx, runId, userId);
          answered = true;
          if (snapshot === null) {
            resolve(null);
            return;
          }
          resolve({
            ...snapshot,
            close: async () => {
              release();
              await transaction;
            },
          });
          await released;
        },
        { isolationLevel: 'repeatable read', accessMode: 'read only' },
      );
      transaction.catch((error: unknown) => {
        if (!answered) {
          reject(error instanceof Error ? error : new Error(String(error)));
        }
      });
    });
  }

  async heads(ids: readonly string[], userId: string): Promise<ReadonlyMap<string, RunExportHead>> {
    if (ids.length === 0) {
      return new Map();
    }
    const listed = sql.join(
      ids.map((id) => sql`${id}`),
      sql`, `,
    );
    const rows = await runLogged(
      this.context.logger,
      'workflowRun.exportHeads',
      describedBy(
        this.context.db.execute<{
          id: string;
          workflow_name: string;
          created_at: Date | string;
          size: string | number;
        }>(sql`
        SELECT r.id, r.workflow_name, r.created_at,
          octet_length(row_to_json(r)::text)
          + coalesce((SELECT sum(octet_length(row_to_json(s)::text)) FROM workflow_run_steps s WHERE s.run_id = r.id), 0)
          + coalesce((SELECT sum(octet_length(row_to_json(m)::text)) FROM workflow_remediations m WHERE m.run_id = r.id), 0)
          + coalesce((SELECT sum(l.original_size) FROM workflow_run_logs l WHERE l.run_id = r.id), 0)
          + coalesce((SELECT octet_length(v.source) FROM workflow_versions v WHERE v.id = r.version_id), 0) AS size
        FROM workflow_runs r
        WHERE r.user_id = ${userId} AND r.id IN (${listed})`),
      ),
    );
    return new Map(
      rows.rows.map((row) => [
        row.id,
        {
          workflowName: row.workflow_name,
          createdAt: new Date(row.created_at),
          size: Number(row.size),
        },
      ]),
    );
  }

  private async read(tx: Transaction, runId: string, userId: string): Promise<RunSnapshot | null> {
    const [row] = await runLogged(
      this.context.logger,
      'workflowRun.snapshot',
      tx
        .select()
        .from(workflowRuns)
        .where(and(eq(workflowRuns.id, runId), eq(workflowRuns.userId, userId))),
    );
    if (row === undefined) {
      return null;
    }
    const [run, [version], logs] = await Promise.all([
      assembleRun(this.context.logger, tx, row),
      runLogged(
        this.context.logger,
        'workflowRun.snapshot.version',
        tx
          .select({ source: workflowVersions.source, contentHash: workflowVersions.contentHash })
          .from(workflowVersions)
          .where(eq(workflowVersions.id, row.versionId)),
      ),
      runLogged(
        this.context.logger,
        'workflowRun.snapshot.logs',
        tx
          .select({
            name: workflowRunLogs.name,
            size: workflowRunLogs.originalSize,
            truncated: workflowRunLogs.truncated,
          })
          .from(workflowRunLogs)
          .where(eq(workflowRunLogs.runId, runId))
          .orderBy(asc(workflowRunLogs.name)),
      ),
    ]);
    return {
      run,
      // `version_id` is a foreign key: the version of a run is always there.
      version: version as RunSnapshot['version'],
      logs,
      log: (name) => this.log(tx, runId, name),
    };
  }

  /** Log [name] of [runId], inflated as its compressed bytes are read, a chunk per query. */
  private async *log(tx: Transaction, runId: string, name: string): AsyncIterable<Uint8Array> {
    // A failure on either side ends the inflated stream with it.
    const inflated = pipeline(
      Readable.from(this.chunks(tx, runId, name)),
      createGunzip(),
      () => undefined,
    );
    for await (const piece of inflated) {
      yield new Uint8Array(piece as Buffer);
    }
  }

  /** The compressed bytes of log [name] of [runId], a chunk per query, as many as it holds. */
  private async *chunks(tx: Transaction, runId: string, name: string): AsyncIterable<Buffer> {
    const sized = await runLogged(
      this.context.logger,
      'workflowRun.snapshot.logSize',
      describedBy(
        tx.execute<{ size: number }>(sql`
          SELECT octet_length(content) AS size
          FROM workflow_run_logs WHERE run_id = ${runId} AND name = ${name}`),
      ),
    );
    // A log the snapshot listed: its row is there for as long as the snapshot is open.
    const { size } = sized.rows[0] as { size: number };
    for (let offset = 1; offset <= size; offset += LOG_CHUNK_BYTES) {
      const result = await runLogged(
        this.context.logger,
        'workflowRun.snapshot.logChunk',
        describedBy(
          tx.execute<{ part: Buffer }>(sql`
            SELECT substring(content FROM ${offset} FOR ${LOG_CHUNK_BYTES}) AS part
            FROM workflow_run_logs WHERE run_id = ${runId} AND name = ${name}`),
        ),
      );
      yield (result.rows[0] as { part: Buffer }).part;
    }
  }
}
