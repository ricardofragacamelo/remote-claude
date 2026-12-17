import { useTranslation } from 'react-i18next';

import { EffortSelect, ModelSelect, useAgentChoices } from '@/features/agent-settings';
import type { AgentChoices } from '@/features/agent-settings';
import { agentOf, effectiveAgent } from '../../lib/workflow-agent';
import { TextControl } from './controls';
import type { ControlProps } from './controls';
import type { FieldContext } from './FieldEditor';

const HINT = 'text-ui-xs text-muted-foreground';

/** What a model or an effort field of a form needs of the screen. */
export interface AgentFieldProps extends ControlProps {
  readonly context: FieldContext;
}

/**
 * The agent of a field of a form: the engine written beside it, else the workflow's, else the
 * installation's default — and, from the workflow, its model and effort when it is the same agent.
 */
function useFieldAgent({ siblings, path, context }: AgentFieldProps) {
  const own = agentOf(siblings);
  const inherited = context.inheritedAt(path ?? '');
  const agent = effectiveAgent(own, inherited, context.defaultEngine);
  // What clearing the field gives: the workflow's, whatever the field holds now.
  const cleared = effectiveAgent(
    { ...own, model: null, effort: null },
    inherited,
    context.defaultEngine,
  );
  const choices = useAgentChoices(agent.engine);
  return {
    agent,
    choices,
    agentName: context.agentName(agent.engine),
    inheritedModel: cleared.inheritedModel ? cleared.model : null,
    inheritedEffort: cleared.inheritedEffort ? cleared.effort : null,
  };
}

/** What both selects of a field take of it and of its agent. */
function selectOf(props: AgentFieldProps, choices: AgentChoices, agentName: string) {
  return {
    id: props.id,
    value: typeof props.value === 'string' ? props.value : null,
    invalid: props.invalid,
    choices,
    agentName,
    onChange: (next: string | null) => {
      props.commit(next ?? undefined);
    },
  };
}

/** The model of a step, a responder or the workflow, among what its agent offers. */
export function ModelControl(props: AgentFieldProps): React.JSX.Element {
  const { t } = useTranslation();
  const { choices, agentName, inheritedModel } = useFieldAgent(props);
  if (choices.failed) {
    return (
      <div className="flex min-w-0 flex-col gap-1">
        <TextControl {...props} />
        <p className={HINT}>{t('workflowEditor.agent.modelsFailed')}</p>
      </div>
    );
  }
  return <ModelSelect {...selectOf(props, choices, agentName)} inherited={inheritedModel} />;
}

/** The effort of a step, a responder or the workflow, among the levels of the model in use. */
export function EffortControl(props: AgentFieldProps): React.JSX.Element {
  const { agent, choices, agentName, inheritedEffort } = useFieldAgent(props);
  return (
    <EffortSelect
      {...selectOf(props, choices, agentName)}
      model={agent.model}
      inherited={inheritedEffort}
    />
  );
}
