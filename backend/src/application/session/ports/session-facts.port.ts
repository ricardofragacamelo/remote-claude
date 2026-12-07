import type { SessionFactDraft } from '@application/shared';

/**
 * Where the session hands over its facts (plan 32, B-15) — the bus, in the product. **Never throws**:
 * a fact is published inside a turn of the agent, and a listener's problem is its own (S-68).
 */
export interface SessionFacts {
  publish(fact: SessionFactDraft): void;
}

export const SESSION_FACTS = Symbol('SessionFacts');
