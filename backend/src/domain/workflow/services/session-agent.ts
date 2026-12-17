import type { WorkflowDefinition } from '../value-objects/workflow-definition.value-object';

/** The agent a session of a workflow runs as: its engine, its model and its effort. */
export interface SessionAgent {
  readonly engine: string | null;
  readonly model: string | null;
  readonly effort: string | null;
}

/** What a step or a responder writes of its agent — each absent where it names none. */
export interface WrittenAgent {
  readonly engine?: string | null;
  readonly model?: string | null;
  readonly effort?: string | null;
}

/**
 * The agent a session runs as: what its step wrote, and the workflow's where it wrote nothing. The
 * model and the effort depend on the agent: the workflow's are taken only by a session of the same
 * agent — another agent's session left with none runs on that agent's configured defaults, as does
 * any session with nothing written anywhere (`null`, resolved when it opens).
 */
export function sessionAgent(definition: WorkflowDefinition, written: WrittenAgent): SessionAgent {
  const engine = written.engine ?? definition.engine;
  const same = engine === definition.engine;
  return {
    engine,
    model: written.model ?? (same ? definition.model : null) ?? null,
    effort: written.effort ?? (same ? definition.effort : null) ?? null,
  };
}
