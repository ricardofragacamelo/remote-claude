import { parse } from 'yaml';

import { agentOf, effectiveAgent, topValues } from './workflow-agent';
import type { WorkflowAgent } from './workflow-agent';

/** The agent of one session or responder, as the panel of permissions says it (plan 42, D-16). */
export interface SessionAgentLine {
  readonly role: 'session' | 'responder';
  /** The step, or the responder (`architect`, `reviewer`). */
  readonly name: string;
  /** The engine, by its id — `null` when none is known at all. */
  readonly engine: string | null;
  /** The agent's name on screen — `null` when no engine is known at all. */
  readonly engineName: string | null;
  readonly model: string | null;
  readonly effort: string | null;
  /** Something stayed for the agent's configured default — the model, the effort. */
  readonly defaulted: boolean;
  /** Where it is written in the text — `null` when it cannot be found. */
  readonly line: number | null;
}

/** What the screen knows of the agents of this installation. */
export interface AgentDirectory {
  /** The installation's default engine. */
  readonly fallbackEngine: string | null;
  nameOf(engine: string | null): string | null;
  /** The configured default of [engine] — its model and effort —, `null` when unknown. */
  defaultsOf(engine: string | null): WorkflowAgent | null;
}

type Values = Readonly<Record<string, unknown>>;

function isMap(value: unknown): value is Values {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Every session step of [steps], its sub-flows included, in the order of the text. */
function sessionsOf(steps: unknown): (readonly [string, Values])[] {
  if (!isMap(steps)) {
    return [];
  }
  return Object.entries(steps).flatMap(([name, step]) => {
    if (!isMap(step)) {
      return [];
    }
    const own: (readonly [string, Values])[] =
      step['action'] === 'session.start' ? [[name, step]] : [];
    return [...own, ...sessionsOf(step['steps'])];
  });
}

/** The line a key named [name] starts at in [text] — the first, indented or not. */
function lineOfKey(text: string, name: string): number | null {
  const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const pattern = new RegExp(`^\\s*${escaped}:`);
  const index = text.split('\n').findIndex((line) => pattern.test(line));
  return index === -1 ? null : index + 1;
}

/** [agent] as the panel says it, the configured defaults filling what stayed `null`. */
function lineOf(
  role: SessionAgentLine['role'],
  name: string,
  agent: WorkflowAgent,
  directory: AgentDirectory,
  line: number | null,
): SessionAgentLine {
  const defaults = directory.defaultsOf(agent.engine);
  return {
    role,
    name,
    engine: agent.engine,
    engineName: directory.nameOf(agent.engine),
    model: agent.model ?? defaults?.model ?? null,
    effort: agent.effort ?? defaults?.effort ?? null,
    defaulted: agent.model === null || agent.effort === null,
    line,
  };
}

/**
 * The agent of each session and responder of [text] (plan 42, B-18, D-16; ADR-034): what it writes,
 * the workflow's where it writes nothing — the model and the effort only on the same engine —, then
 * the installation's default engine; what stays empty is the agent's configured default, said as such.
 */
export function sessionAgentLines(text: string, directory: AgentDirectory): SessionAgentLine[] {
  const top = topValues(text);
  const workflow = agentOf(top);
  const sessions = sessionsOf(top['steps']).map(([name, step]) =>
    lineOf(
      'session',
      name,
      effectiveAgent(agentOf(step), workflow, directory.fallbackEngine),
      directory,
      lineOfKey(text, name),
    ),
  );
  const responders = isMap(top['responders']) ? top['responders'] : {};
  const answering = Object.entries(responders).flatMap(([name, settings]) =>
    isMap(settings)
      ? [
          lineOf(
            'responder',
            name,
            effectiveAgent(agentOf(settings), workflow, directory.fallbackEngine),
            directory,
            lineOfKey(text, name),
          ),
        ]
      : [],
  );
  return [...sessions, ...answering];
}

/** Whether [text] reads as YAML at all — the panel waits for it otherwise. */
export function readsAsYaml(text: string): boolean {
  try {
    parse(text);
    return true;
  } catch {
    return false;
  }
}
