import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';

import { ChoiceSelect } from '@/shared/components/ChoiceSelect';
import type { AgentChoices } from '../hooks/useAgentChoices';
import type { EffectiveValue } from '../types/defaults';

export { FORM_CONTROL as SELECT_CLASS } from '@/shared/components/ChoiceSelect';

/** Where a default comes from, said beside it — named in full for the check of the catalogues. */
const FROM_KEYS: Readonly<Record<EffectiveValue['from'], string>> = {
  folder: 'workflowEditor.agent.fromFolder',
  user: 'workflowEditor.agent.fromUser',
  installation: 'workflowEditor.agent.fromInstallation',
};

/** The levels of effort, by the names the session's screen already gives them. */
const EFFORT_KEYS: Readonly<Record<string, string>> = {
  low: 'sessions.effort.low',
  medium: 'sessions.effort.medium',
  high: 'sessions.effort.high',
  xhigh: 'sessions.effort.xhigh',
  max: 'sessions.effort.max',
};

const EFFORTS = Object.keys(EFFORT_KEYS);
const HINT = 'text-ui-xs text-muted-foreground';

export function effortLabel(t: TFunction, level: string): string {
  const key = EFFORT_KEYS[level];
  return key === undefined ? level : t(key);
}

/** "The agent's default — X (your default)": what applies when nothing is chosen anywhere. */
function configuredLabel(
  t: TFunction,
  key: string,
  value: EffectiveValue | null,
  shown: string,
): string {
  if (value === null || value.value === null) return t('workflowEditor.agent.defaultModelUnknown');
  return t(key, { model: shown, effort: shown, from: t(FROM_KEYS[value.from]) });
}

/** What every select of the agent takes. */
export interface AgentSelectProps {
  readonly id?: string;
  readonly label?: string;
  readonly value: string | null;
  readonly invalid?: boolean;
  readonly choices: AgentChoices;
  readonly agentName: string;
  /** What the workflow gives this session where it chooses nothing — the first option, then. */
  readonly inherited?: string | null;
  onChange(value: string | null): void;
}

/** Under the select: still reading, or what it offers and whose the values are. */
function AgentHint({
  choices,
  agentName,
  detail,
}: {
  readonly choices: AgentChoices;
  readonly agentName: string;
  readonly detail: string | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  if (choices.isLoading) {
    return <p className={HINT}>{t('workflowEditor.agent.loading')}</p>;
  }
  return (
    <>
      {detail !== null && detail !== '' && <p className={HINT}>{detail}</p>}
      <p className={HINT}>{t('workflowEditor.agent.accepted', { agent: agentName })}</p>
    </>
  );
}

/** The options of the model: what applies with none first, a model not offered kept, the models. */
function ModelOptions({
  choices,
  chosen,
  inherited,
}: {
  readonly choices: AgentChoices;
  readonly chosen: string;
  readonly inherited: string | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  const nameOf = (model: string | null): string =>
    choices.models.find((each) => each.value === model)?.displayName ?? model ?? '';
  const offered = choices.models.some((each) => each.value === chosen);
  return (
    <>
      <option value="">
        {inherited === null
          ? configuredLabel(
              t,
              'workflowEditor.agent.defaultModel',
              choices.defaultModel,
              nameOf(choices.defaultModel?.value ?? null),
            )
          : t('workflowEditor.agent.workflowModel', { model: nameOf(inherited) })}
      </option>
      {chosen !== '' && !offered && (
        <option value={chosen}>{t('workflowEditor.agent.notOffered', { model: chosen })}</option>
      )}
      {choices.models.map((model) => (
        <option key={model.value} value={model.value}>
          {model.displayName}
        </option>
      ))}
    </>
  );
}

/**
 * The model of an agent: chosen among what that agent offers, the first choice being what applies
 * with none — the workflow's model, or the agent's configured default, named with where it comes
 * from. A model it does not offer stays, said as such.
 */
export function ModelSelect(props: AgentSelectProps): React.JSX.Element {
  const { id, label, value, invalid = false, choices, agentName, inherited = null } = props;
  const chosen = value ?? '';
  const applied = chosen === '' ? (inherited ?? choices.defaultModel?.value ?? null) : chosen;
  const described = choices.models.find((each) => each.value === applied);
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <ChoiceSelect
        id={id}
        aria-label={label}
        value={chosen}
        invalid={invalid}
        aria-busy={choices.isLoading}
        onPick={props.onChange}
      >
        <ModelOptions choices={choices} chosen={chosen} inherited={inherited} />
      </ChoiceSelect>
      <AgentHint choices={choices} agentName={agentName} detail={described?.description ?? null} />
    </div>
  );
}

/** The levels [model] takes — every level when the model is not known. */
export function levelsOf(choices: AgentChoices, model: string | null): readonly string[] {
  const found = choices.models.find((each) => each.value === model);
  return found === undefined ? EFFORTS : found.supportedEffortLevels;
}

/** The options of the effort: what applies with none first, a level not taken kept, the levels. */
function EffortOptions({
  choices,
  chosen,
  levels,
  inherited,
}: {
  readonly choices: AgentChoices;
  readonly chosen: string;
  readonly levels: readonly string[];
  readonly inherited: string | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  const level = choices.defaultEffort?.value ?? null;
  return (
    <>
      <option value="">
        {inherited === null
          ? configuredLabel(
              t,
              'workflowEditor.agent.defaultEffort',
              choices.defaultEffort,
              level === null ? '' : effortLabel(t, level),
            )
          : t('workflowEditor.agent.workflowEffort', { effort: effortLabel(t, inherited) })}
      </option>
      {chosen !== '' && !levels.includes(chosen) && (
        <option value={chosen}>
          {t('workflowEditor.agent.notOffered', { model: effortLabel(t, chosen) })}
        </option>
      )}
      {levels.map((each) => (
        <option key={each} value={each}>
          {effortLabel(t, each)}
        </option>
      ))}
    </>
  );
}

/**
 * How much the agent thinks: the levels [model] takes — the model in use, chosen or default —, the
 * first choice being what applies with none, named with where it comes from.
 */
export function EffortSelect(
  props: AgentSelectProps & { readonly model: string | null },
): React.JSX.Element {
  const { t } = useTranslation();
  const { id, label, value, invalid = false, choices, agentName, inherited = null } = props;
  const chosen = value ?? '';
  const levels = levelsOf(choices, props.model ?? choices.defaultModel?.value ?? null);
  const none = !choices.isLoading && levels.length === 0;
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <ChoiceSelect
        id={id}
        aria-label={label}
        value={chosen}
        invalid={invalid}
        aria-busy={choices.isLoading}
        disabled={none && chosen === ''}
        onPick={props.onChange}
      >
        <EffortOptions choices={choices} chosen={chosen} levels={levels} inherited={inherited} />
      </ChoiceSelect>
      {none ? (
        <p className={HINT}>{t('workflowEditor.agent.noEffort')}</p>
      ) : (
        <AgentHint choices={choices} agentName={agentName} detail={null} />
      )}
    </div>
  );
}
