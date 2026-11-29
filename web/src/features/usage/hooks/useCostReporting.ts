import { useEngines } from '@/features/session';

/** Which agents report a cost — what decides between a cost and "not reported" (plan 28, B-15). */
export interface CostReporting {
  /** Whether any agent of this installation reports one — or the engines are not read yet. */
  readonly any: boolean;

  /** Whether `engine` reports one; an engine nobody listed is taken at its word, the cost it sent. */
  reports(engine: string | null): boolean;
}

/**
 * The capability `cost` of each engine, from `GET /engines`: an engine that does not announce
 * `cost: 'usd'` shows tokens only, and its cost reads "not reported by the agent" — never a zero it
 * did not say (B-15).
 */
export function useCostReporting(): CostReporting {
  const { directory } = useEngines();
  const engines = directory?.engines ?? [];
  const costOf = (engine: string | null): boolean => {
    const found = engines.find((each) => each.id === engine);
    return found === undefined || found.capabilities.cost === 'usd';
  };

  return {
    any: engines.length === 0 || engines.some((each) => each.capabilities.cost === 'usd'),
    reports: costOf,
  };
}
