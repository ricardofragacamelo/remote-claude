import { useAgentChoices } from '@/features/agent-settings';
import { useEngines } from '@/features/session';
import type { AgentDirectory } from '../lib/session-agents';
import { agentOf, topValues } from '../lib/workflow-agent';

/**
 * What the screen knows of the agents of the workflow on the editor (plan 42, B-17, B-18): their
 * names, the installation's default engine, and the configured default model and effort of the engine
 * the workflow runs on — what a session that chooses nothing gets (ADR-034).
 */
export function useAgentDirectory(text: string): AgentDirectory {
  const engines = useEngines();
  const fallbackEngine = engines.directory?.defaultEngine ?? null;
  const engine = agentOf(topValues(text)).engine ?? fallbackEngine;
  const choices = useAgentChoices(engine);
  return {
    fallbackEngine,
    nameOf: (named) => (named === null ? null : engines.nameOf(named)),
    defaultsOf: (named) =>
      named === engine
        ? {
            engine: named,
            model: choices.defaultModel?.value ?? null,
            effort: choices.defaultEffort?.value ?? null,
          }
        : null,
  };
}
