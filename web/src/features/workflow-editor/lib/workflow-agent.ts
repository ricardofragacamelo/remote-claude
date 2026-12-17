import { parse } from 'yaml';

/** The agent a session runs as: its engine, its model and its effort — each `null` for the default. */
export interface WorkflowAgent {
  readonly engine: string | null;
  readonly model: string | null;
  readonly effort: string | null;
}

export const NO_AGENT: WorkflowAgent = { engine: null, model: null, effort: null };

const textOf = (value: unknown): string | null =>
  typeof value === 'string' && value.trim() !== '' ? value : null;

/** The top of [text] as values, by field — none when it does not read as a map. */
export function topValues(text: string): Readonly<Record<string, unknown>> {
  try {
    const value: unknown = parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
}

/** The agent [values] write — of the top of a workflow, of a step, of a responder. */
export function agentOf(values: Readonly<Record<string, unknown>> | undefined): WorkflowAgent {
  return {
    engine: textOf(values?.['engine']),
    model: textOf(values?.['model']),
    effort: textOf(values?.['effort']),
  };
}

/** Whether the workflow's agent [inherited] is the agent [engine] — its own engine, or the default. */
function sameAgent(
  inherited: WorkflowAgent | null,
  engine: string | null,
  fallbackEngine: string | null,
): inherited is WorkflowAgent {
  return inherited !== null && (inherited.engine ?? fallbackEngine) === engine;
}

/**
 * The agent a session written with [own] runs as, the workflow's [inherited] where it writes nothing
 * — the model and the effort only from a workflow of the same agent (the backend's rule); then
 * [fallbackEngine], the installation's default. What stays `null` is the agent's configured default.
 */
export function effectiveAgent(
  own: WorkflowAgent,
  inherited: WorkflowAgent | null,
  fallbackEngine: string | null,
): WorkflowAgent & { readonly inheritedModel: boolean; readonly inheritedEffort: boolean } {
  const engine = own.engine ?? inherited?.engine ?? fallbackEngine;
  const from = sameAgent(inherited, engine, fallbackEngine) ? inherited : NO_AGENT;
  return {
    engine,
    model: own.model ?? from.model,
    effort: own.effort ?? from.effort,
    inheritedModel: own.model === null && from.model !== null,
    inheritedEffort: own.effort === null && from.effort !== null,
  };
}
