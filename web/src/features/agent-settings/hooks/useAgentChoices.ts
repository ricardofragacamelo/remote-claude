import { useQuery } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { fetchDefaults, fetchModels } from '../services/agent-settings.service';
import type { AgentModel, DefaultsView, EffectiveValue } from '../types/defaults';
import { agentSettingsKeys } from './agent-settings-keys';

/**
 * What a form that names a model or an effort chooses among, for one engine: the models its
 * installation offers — each with the levels of effort it takes — and the model and the effort a
 * session opens with when the form names none, with where each comes from.
 */
export interface AgentChoices {
  readonly models: readonly AgentModel[];
  readonly defaultModel: EffectiveValue | null;
  readonly defaultEffort: EffectiveValue | null;
  readonly isLoading: boolean;
  /** The models could not be read — the form then takes a name as written. */
  readonly failed: boolean;
}

/**
 * The choices of [engine] for [folder] — the defaults of that folder, of the user, of the installation
 * —, read only, shared with the agent's settings screen through the same cache; nothing is asked while
 * the engine is not known yet (`null`).
 */
export function useAgentChoices(engine: string | null, folder?: string): AgentChoices {
  const enabled = engine !== null && engine !== '';
  const name = engine ?? '';
  const defaults = useQuery<DefaultsView, AppError>({
    queryKey: agentSettingsKeys.defaults(name, folder),
    queryFn: () => fetchDefaults(name, folder),
    enabled,
    retry: false,
  });
  const models = useQuery<readonly AgentModel[], AppError>({
    queryKey: agentSettingsKeys.models(name, folder),
    queryFn: () => fetchModels(name, folder),
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });
  return {
    models: models.data ?? [],
    defaultModel: defaults.data?.effective.model ?? null,
    defaultEffort: defaults.data?.effective.effort ?? null,
    isLoading: enabled && (models.isPending || defaults.isPending),
    failed: models.error !== null,
  };
}
