import { Inject, Injectable } from '@nestjs/common';
import { sql } from 'drizzle-orm';

import type {
  StepStatsQuery,
  StepStatsRow,
  StepStatsRows,
  WorkflowStepStatsSource,
} from '@application/workflow';
import { PERSISTENCE_CONTEXT } from '@infra/database/persistence-context';
import type { PersistenceContext } from '@infra/database/persistence-context';
import { describedBy, runLogged } from '../query-logging';

/** One row as PostgreSQL answers it: numbers as text, a `grouped` bit for the row of every agent. */
interface Raw extends Record<string, unknown> {
  readonly step: string;
  readonly whole: boolean;
  readonly engine: string | null;
  readonly model: string | null;
  readonly effort: string | null;
  readonly runs: string;
  readonly failures: string;
  readonly avg_ms: string | null;
  readonly p90_ms: string | null;
  readonly avg_cost: string | null;
  readonly sd_cost: string | null;
  readonly p90_cost: string | null;
  readonly last_failure_at: Date | string | null;
  readonly last_failure_code: string | null;
  readonly counted: string;
  readonly cost_unit: string | null;
}

function count(text: string | null): number | null {
  return text === null ? null : Math.round(Number(text));
}

function rowOf(raw: Raw): StepStatsRow {
  return {
    step: raw.step,
    agent: raw.whole ? null : { engine: raw.engine, model: raw.model, effort: raw.effort },
    runs: Number(raw.runs),
    failures: Number(raw.failures),
    avgDurationMs: count(raw.avg_ms),
    p90DurationMs: count(raw.p90_ms),
    avgCost: raw.avg_cost,
    costStdDev: raw.sd_cost,
    p90Cost: raw.p90_cost,
    lastFailure:
      raw.last_failure_at === null
        ? null
        : { code: raw.last_failure_code ?? 'unknown', at: new Date(raw.last_failure_at) },
  };
}

/**
 * The statistics by step in PostgreSQL (plan 42, B-07): **one** query. The last N runs of the
 * workflow that finished, native — the partial index `workflow_runs_stats_idx` reads exactly those —,
 * of the version and the trigger asked; their entries that ended (succeeded or failed) grouped by step
 * and, with `GROUPING SETS`, by step and agent too. Money stays `numeric`, rounded to 9 places.
 */
@Injectable()
export class DrizzleWorkflowStepStats implements WorkflowStepStatsSource {
  constructor(@Inject(PERSISTENCE_CONTEXT) private readonly context: PersistenceContext) {}

  async of(workflowId: string, query: StepStatsQuery): Promise<StepStatsRows> {
    const version = query.version === null ? sql`` : sql`AND r.version = ${query.version}`;
    const trigger = query.trigger === null ? sql`` : sql`AND r.trigger ->> 'on' = ${query.trigger}`;
    const result = await runLogged(
      this.context.logger,
      'workflowStepStats.of',
      describedBy(
        this.context.db.execute<Raw>(sql`
        WITH recent AS (
          SELECT r.id, r.cost_unit FROM workflow_runs r
          WHERE r.workflow_id = ${workflowId} AND r.origin = 'native' AND r.finished_at IS NOT NULL
            ${version} ${trigger}
          ORDER BY r.finished_at DESC
          LIMIT ${query.runs}
        ),
        ended AS (
          SELECT s.step, s.status, s.error ->> 'kind' AS code, s.finished_at,
            s.agent ->> 'engine' AS engine, s.agent ->> 'model' AS model,
            s.agent ->> 'effort' AS effort,
            EXTRACT(EPOCH FROM (s.finished_at - s.started_at)) * 1000 AS ms,
            s.cost_amount
          FROM workflow_run_steps s JOIN recent ON recent.id = s.run_id
          WHERE s.status IN ('succeeded', 'failed') AND s.finished_at IS NOT NULL
        )
        SELECT step, GROUPING(engine, model, effort) <> 0 AS whole, engine, model, effort,
          count(*) AS runs,
          count(*) FILTER (WHERE status = 'failed') AS failures,
          round(avg(ms)::numeric, 0)::text AS avg_ms,
          round(percentile_cont(0.9) WITHIN GROUP (ORDER BY ms)::numeric, 0)::text AS p90_ms,
          round(avg(cost_amount), 9)::text AS avg_cost,
          round(stddev_pop(cost_amount), 9)::text AS sd_cost,
          round((percentile_cont(0.9) WITHIN GROUP (ORDER BY cost_amount))::numeric, 9)::text
            AS p90_cost,
          max(finished_at) FILTER (WHERE status = 'failed') AS last_failure_at,
          (array_agg(code ORDER BY finished_at DESC) FILTER (WHERE status = 'failed'))[1]
            AS last_failure_code,
          (SELECT count(*) FROM recent)::text AS counted,
          (SELECT min(cost_unit) FROM recent) AS cost_unit
        FROM ended
        GROUP BY GROUPING SETS ((step), (step, engine, model, effort))
        ORDER BY step, whole DESC, engine NULLS FIRST, model NULLS FIRST, effort NULLS FIRST`),
      ),
    );
    const first = result.rows[0];
    return {
      counted: first === undefined ? await this.counted(workflowId, query) : Number(first.counted),
      costUnit: first?.cost_unit ?? 'usd',
      rows: result.rows.map(rowOf),
    };
  }

  /** How many runs a read with no entry counted — runs that ended before any step did. */
  private async counted(workflowId: string, query: StepStatsQuery): Promise<number> {
    const version = query.version === null ? sql`` : sql`AND version = ${query.version}`;
    const trigger = query.trigger === null ? sql`` : sql`AND trigger ->> 'on' = ${query.trigger}`;
    const result = await runLogged(
      this.context.logger,
      'workflowStepStats.counted',
      describedBy(
        this.context.db.execute<{ counted: string }>(sql`
        SELECT count(*)::text AS counted FROM (
          SELECT id FROM workflow_runs
          WHERE workflow_id = ${workflowId} AND origin = 'native' AND finished_at IS NOT NULL
            ${version} ${trigger}
          ORDER BY finished_at DESC LIMIT ${query.runs}) recent`),
      ),
    );
    return Number(result.rows[0]?.counted ?? 0);
  }
}
