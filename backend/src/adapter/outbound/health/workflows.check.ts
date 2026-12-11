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
    const parked = census.parked ?? [];
    const owned = ownedOf(census, parked);

    return {
      status: 'ok',
      messageKey: 'diagnostics.check.workflows',
      params: { active: census.active.length, discarded, parked: parked.length },
      details: { active: census.active.length, discarded, parked: parked.length },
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

type Census = Awaited<ReturnType<WorkflowCensus['census']>>;

/** What each user sees of their own: their runs, their parked conversations, their refused imports. */
function ownedOf(
  census: Census,
  parked: NonNullable<Census['parked']>,
): Map<string, HealthAddendum> {
  const owned = new Map<string, HealthAddendum>();
  const add = (userId: string, field: string, value: unknown) => {
    const own = owned.get(userId)?.details ?? {};
    const listed = (own[field] as unknown[] | undefined) ?? [];
    owned.set(userId, { details: { ...own, [field]: [...listed, value] } });
  };
  for (const run of census.active) {
    const own = owned.get(run.userId)?.details ?? {};
    owned.set(run.userId, { details: { ...own, mine: Number(own['mine'] ?? 0) + 1 } });
  }
  // The conversations parked for a person (plan 34, S-160).
  for (const one of parked) {
    add(one.userId, 'parked', {
      runId: one.runId,
      item: one.item,
      since: one.since,
      kind: one.kind,
    });
  }
  for (const refusal of census.refusedImports) {
    add(refusal.userId, 'refusedImports', {
      from: refusal.from,
      reason: refusal.reason,
      ...(refusal.bytes === undefined ? {} : { bytes: refusal.bytes }),
      at: refusal.at,
    });
  }
  return owned;
}
