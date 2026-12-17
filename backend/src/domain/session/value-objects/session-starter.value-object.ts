/**
 * Who opened a session (plan 32, B-16): a person, from a screen — or a run of a workflow, with its
 * batch and how deep the chain of runs is. What a trigger filters by (`session.origin`) and what
 * keeps workflows from setting each other off without end (`maxDepth`).
 */
export type SessionStarter =
  | { readonly kind: 'human' }
  | {
      readonly kind: 'workflow';
      readonly runId: string;
      /** The batch of the run, inside a `foreach` or a `repeat` (plan 34). */
      readonly item: number | null;
      /** How deep the chain is: the depth of the run that opened it. */
      readonly depth: number;
    }
  | {
      /**
       * The workflow assistant of the editor (plan 38, B-05; D-17): read-only, never a trigger,
       * without the person's MCP servers. Its owner is the session's.
       */
      readonly kind: 'builder';
      /** The workflow it helps with — `null` while it writes a new one (plan 41, D-06). */
      readonly workflowId: string | null;
    };

/** A session a person opened — every session but a workflow's or the assistant's. */
export const HUMAN_STARTER: SessionStarter = { kind: 'human' };

/** The depth of the chain a session is in: 0 for a person's. */
export function depthOf(starter: SessionStarter): number {
  return starter.kind === 'workflow' ? starter.depth : 0;
}
