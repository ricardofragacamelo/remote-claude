import { HEALTH_CHECK_TIMEOUT_MS } from '@application/diagnostics';
import type { HealthCheck, WorkflowCensus } from '@application/diagnostics';
import type { HealthAddendum, HealthOutcome } from '@domain/diagnostics';

/**
 * `workflows` (plan 32, B-24): the runs in the engine's hands and the triggers the admission refused
 * since the backend started. Only informative — a refusal is a limit doing its work. Everybody sees
 * the totals; each user their own runs and their imports refused lately, with why (B-34); the
 * operator the refusals by reason and the newest ones.
 */
export class WorkflowsHealthCheck implements HealthCheck {
  readonly id = 'workflows';
  readonly category = 'server';
  readonly timeoutMs = HEALTH_CHECK_TIMEOUT_MS;

  constructor(private readonly workflows: WorkflowCensus) {}

  async run(): Promise<HealthOutcome> {
    const census = await this.workflows.census();
    const discarded = Object.values(census.discards).reduce((total, count) => total + count, 0);
    const mine = new Map<string, number>();
    for (const run of census.active) {
      mine.set(run.userId, (mine.get(run.userId) ?? 0) + 1);
    }
    const owned = new Map<string, HealthAddendum>(
      [...mine].map(([subject, runs]) => [subject, { details: { mine: runs } }]),
    );
    for (const refusal of census.refusedImports) {
      const own = owned.get(refusal.userId)?.details ?? {};
      const refused = (own['refusedImports'] as unknown[] | undefined) ?? [];
      owned.set(refusal.userId, {
        details: {
          ...own,
          refusedImports: [
            ...refused,
            {
              from: refusal.from,
              reason: refusal.reason,
              ...(refusal.bytes === undefined ? {} : { bytes: refusal.bytes }),
              at: refusal.at,
            },
          ],
        },
      });
    }

    return {
      status: 'ok',
      messageKey: 'diagnostics.check.workflows',
      params: { active: census.active.length, discarded },
      details: { active: census.active.length, discarded },
      operator: {
        details: {
          discards: { ...census.discards },
          recent: [...census.recent],
          refusedImports: census.refusedImports.length,
        },
      },
      owned,
    };
  }
}
