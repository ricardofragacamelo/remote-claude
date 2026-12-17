import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { useEngines } from '@/features/session';
import { cn } from '@/shared/lib/utils';

import { useAgentChoices } from '../hooks/useAgentChoices';
import { EffortSelect, ModelSelect, SELECT_CLASS, levelsOf } from './AgentSelects';

const LABEL = 'text-ui-sm';

/** The agent a session runs as: its engine, its model and its effort — each `null` for the default. */
export interface SessionAgentChoice {
  readonly engine: string | null;
  readonly model: string | null;
  readonly effort: string | null;
}

/**
 * The agent a session runs as — always the three together: the engine, its model among what that
 * engine offers, and the effort among the levels of that model; each left empty runs on the agent's
 * configured default for [folder], named in its first option with where it comes from. Changing the
 * engine clears the model and the effort — they belong to an engine —, and a model that does not
 * take the effort chosen clears it.
 */
export function AgentPicker({
  agent,
  folder,
  onChange,
}: {
  readonly agent: SessionAgentChoice;
  readonly folder?: string;
  onChange(agent: SessionAgentChoice): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const engines = useEngines();
  const defaultEngine = engines.directory?.defaultEngine ?? null;
  const engine = agent.engine ?? defaultEngine;
  const choices = useAgentChoices(engine, folder);
  const name = engines.nameOf(engine);
  return (
    <fieldset className="grid min-w-0 gap-3 sm:grid-cols-3">
      <legend className="sr-only">{t('workflowEditor.agent.legend')}</legend>
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={`${id}-engine`} className={LABEL}>
          {t('workflowEditor.agent.engine')}
        </label>
        <select
          id={`${id}-engine`}
          value={agent.engine ?? ''}
          className={cn(SELECT_CLASS, 'border-border')}
          onChange={(event) => {
            onChange({
              engine: event.target.value === '' ? null : event.target.value,
              model: null,
              effort: null,
            });
          }}
        >
          <option value="">
            {t('workflowEditor.agent.defaultEngine', { agent: engines.nameOf(defaultEngine) })}
          </option>
          {(engines.directory?.engines ?? []).map((each) => (
            <option key={each.id} value={each.id}>
              {each.displayName}
            </option>
          ))}
        </select>
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={`${id}-model`} className={LABEL}>
          {t('workflowEditor.agent.model')}
        </label>
        <ModelSelect
          id={`${id}-model`}
          value={agent.model}
          choices={choices}
          agentName={name}
          onChange={(model) => {
            const levels = levelsOf(choices, model ?? choices.defaultModel?.value ?? null);
            const effort =
              agent.effort !== null && levels.includes(agent.effort) ? agent.effort : null;
            onChange({ ...agent, model, effort });
          }}
        />
      </div>
      <div className="flex min-w-0 flex-col gap-1">
        <label htmlFor={`${id}-effort`} className={LABEL}>
          {t('workflowEditor.agent.effort')}
        </label>
        <EffortSelect
          id={`${id}-effort`}
          value={agent.effort}
          choices={choices}
          agentName={name}
          model={agent.model}
          onChange={(effort) => {
            onChange({ ...agent, effort });
          }}
        />
      </div>
    </fieldset>
  );
}
