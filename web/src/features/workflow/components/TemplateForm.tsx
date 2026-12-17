import { useEffect, useRef, useState } from 'react';
import type { TFunction } from 'i18next';
import { useTranslation } from 'react-i18next';
import type { WorkflowTemplate, WorkflowTemplateInput } from '@remote-claude/contracts';

import { AgentPicker } from '@/features/agent-settings';
import type { SessionAgentChoice } from '@/features/agent-settings';
import { Button } from '@/shared/components/ui/button';
import { LearnMore } from '@/shared/components/LearnMore';
import { useCustomizeTemplate, useStartTemplate } from '../hooks/useWorkflowTemplates';
import { FIELD } from '../lib/field-style';
import { AUTONOMY_KEYS, COMMIT_KEYS, TEMPLATE_TEXT_KEYS } from '../lib/labels';
import { AUTONOMY_PROFILES, COMMIT_POLICIES } from '../types/workflow';
import type { AutonomyProfile, CommitPolicy, TemplateFields } from '../types/workflow';
import { ErrorLine } from './ErrorLine';
import { WorkflowFolder } from './FolderFields';
import { ListField, SpecField } from './TemplateFields';

export interface TemplateFormProps {
  readonly template: WorkflowTemplate;
  onStarted(runId: string): void;
  /** The workflow "Customize" created — opened where workflows are edited (B-29). */
  onCustomized(workflowId: string): void;
}

/** One input of the model and what it holds: a text, or — a list — its items. */
type InputValue =
  | { readonly input: WorkflowTemplateInput; readonly kind: 'text'; readonly value: string }
  | {
      readonly input: WorkflowTemplateInput;
      readonly kind: 'list';
      readonly value: readonly string[];
    };

/** What the form holds, as typed. */
interface FormState {
  readonly workspace: string;
  readonly inputs: readonly InputValue[];
  readonly autonomy: AutonomyProfile;
  readonly agent: SessionAgentChoice;
  readonly budget: string;
  readonly timeout: string;
  readonly commit: CommitPolicy;
}

function initialState(template: WorkflowTemplate): FormState {
  return {
    workspace: '',
    inputs: template.inputs.map((input): InputValue =>
      input.type === 'list'
        ? { input, kind: 'list', value: [] }
        : { input, kind: 'text', value: input.defaultValue ?? '' },
    ),
    autonomy: 'balanced',
    agent: { engine: null, model: null, effort: null },
    budget: '',
    timeout: '',
    commit: 'perItem',
  };
}

/** The agent as the route takes it: what was left on the default is left out. */
function agentFieldsOf(
  agent: SessionAgentChoice,
): Pick<TemplateFields, 'engine' | 'model' | 'effort'> {
  return Object.fromEntries(Object.entries(agent).filter(([, value]) => value !== null));
}

/** The fields of the form as the route takes them: what was left empty is left out. */
function fieldsOf(template: WorkflowTemplate, state: FormState): TemplateFields {
  const inputs = Object.fromEntries(
    state.inputs.flatMap((entry) => {
      const given =
        entry.kind === 'list'
          ? entry.value.map((line) => line.trim()).filter((line) => line !== '')
          : entry.value.trim();
      return given.length === 0 ? [] : [[entry.input.name, given]];
    }),
  );
  return {
    inputs,
    workspace: state.workspace,
    autonomy: state.autonomy,
    commit: state.commit,
    ...agentFieldsOf(state.agent),
    // Empty is no limit (plan 32, D-84); anything else goes as it is, for the backend to refuse.
    ...(template.budgetRequired && state.budget.trim() !== ''
      ? { budgetUsd: Number(state.budget) }
      : {}),
    ...(state.timeout.trim() === '' ? {} : { timeout: state.timeout.trim() }),
  };
}

/** The id of the control of a field the backend may name in `details[].field`. */
function fieldId(field: string): string {
  return `template-${field.replace(/[^A-Za-z0-9]+/g, '-')}`;
}

/** What each refusal of a field says — named in full so the i18n check sees each key. */
const RULE_KEYS: Readonly<Record<string, string>> = {
  required: 'workflow.runRule.required',
  unknown: 'workflow.runRule.unknown',
  maxItems: 'workflow.runRule.maxItems',
};

/** The words of the model's keys, in the person's language — what "Customize" writes (D-76). */
function textsOf(t: TFunction): Record<string, string> {
  return Object.fromEntries(TEMPLATE_TEXT_KEYS.map((key) => [key, t(key)]));
}

/**
 * The form of a model (plan 34, B-30; proposal §9.10): the folder, the model's own inputs — the spec
 * a file or folder of that folder, the batches a list —, the autonomy with what each profile means,
 * the budget only when the engine reports cost (S-180), the time and git. A field the backend refused
 * is marked and the first one focused (S-179); "Run" is held while the request is on its way.
 */
export function TemplateForm({
  template,
  onStarted,
  onCustomized,
}: TemplateFormProps): React.JSX.Element {
  const { t } = useTranslation();
  const [state, setState] = useState<FormState>(() => initialState(template));
  const start = useStartTemplate(template.id);
  const customize = useCustomizeTemplate(template.id);
  const refusal = start.error ?? customize.error;
  const problems = new Map(
    (refusal?.details ?? []).map((detail) => [detail.field, detail.rule] as const),
  );
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    // The first field refused gets the focus (S-179).
    form.current?.querySelector<HTMLElement>('[aria-invalid="true"], [data-problem]')?.focus();
  }, [refusal]);

  const problemOf = (field: string): string | null => problems.get(field) ?? null;
  const set = (patch: Partial<FormState>): void => setState({ ...state, ...patch });

  return (
    <form
      ref={form}
      className="flex flex-col gap-4 rounded-lg border border-border bg-card p-4 text-ui-sm"
      aria-label={t(template.titleKey)}
      onSubmit={(event) => {
        event.preventDefault();
        start.mutate(fieldsOf(template, state), {
          onSuccess: (started) => {
            // Held by the global switch, it has no run yet: the form says so and stays (S-228).
            if (started.runId !== null) {
              onStarted(started.runId);
            }
          },
        });
      }}
    >
      <h2 className="text-sm font-semibold">{t(template.titleKey)}</h2>
      <WhereAndAgent state={state} set={set} problemOf={problemOf} />
      {state.inputs.map((entry, at) => (
        <InputField
          key={entry.input.name}
          entry={entry}
          folder={state.workspace === '' ? null : state.workspace}
          problem={problemOf(`inputs.${entry.input.name}`) ?? problemOf(entry.input.name)}
          onChange={(changed) =>
            set({ inputs: state.inputs.map((each, index) => (index === at ? changed : each)) })
          }
        />
      ))}
      {start.data?.held === true && <p role="status">{t('workflow.run.held')}</p>}
      <div className="grid items-start gap-4 md:grid-cols-2">
        <Field
          id={fieldId('autonomy')}
          label={t('workflow.runForm.autonomy')}
          problem={problemOf('autonomy')}
        >
          <div className="flex items-center gap-2">
            <select
              id={fieldId('autonomy')}
              className={FIELD}
              value={state.autonomy}
              onChange={(event) => set({ autonomy: event.target.value as AutonomyProfile })}
            >
              {AUTONOMY_PROFILES.map((profile) => (
                <option key={profile} value={profile}>
                  {t(AUTONOMY_KEYS[profile].label)}
                </option>
              ))}
            </select>
            <span className="shrink-0">
              <LearnMore section="autonomy" topic={t('workflow.topic.autonomyHeading')} />
            </span>
          </div>
          <span className="text-muted-foreground">{t(AUTONOMY_KEYS[state.autonomy].meaning)}</span>
        </Field>
        {template.budgetRequired && (
          <BudgetField
            value={state.budget}
            problem={problemOf('budgetUsd')}
            onChange={(budget) => set({ budget })}
          />
        )}
        <Field
          id={fieldId('timeout')}
          label={t('workflow.runForm.timeout')}
          problem={problemOf('timeout')}
        >
          <input
            id={fieldId('timeout')}
            className={FIELD}
            placeholder={t('workflow.runForm.timeoutExample')}
            aria-invalid={problemOf('timeout') !== null}
            value={state.timeout}
            onChange={(event) => set({ timeout: event.target.value })}
          />
        </Field>
        <Field
          id={fieldId('commit')}
          label={t('workflow.runForm.commit')}
          problem={problemOf('commit')}
        >
          <select
            id={fieldId('commit')}
            className={FIELD}
            value={state.commit}
            onChange={(event) => set({ commit: event.target.value as CommitPolicy })}
          >
            {COMMIT_POLICIES.map((policy) => (
              <option key={policy} value={policy}>
                {t(COMMIT_KEYS[policy])}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {problems.size === 0 && <ErrorLine error={refusal} />}
      <FormActions
        starting={start.isPending}
        available={template.available}
        customizing={customize.isPending}
        onCustomize={() => {
          customize.mutate(
            { ...withoutInputs(fieldsOf(template, state)), texts: textsOf(t) },
            { onSuccess: (created) => onCustomized(created.id) },
          );
        }}
      />
    </form>
  );
}

/** "Run", held while the request is on its way (S-179), and "Customize". */
/**
 * The folder the run works in, and the agent it runs as — the engine, its model and its effort, each
 * with its configured default for that folder in view (ADR-034).
 */
function WhereAndAgent({
  state,
  set,
  problemOf,
}: {
  readonly state: FormState;
  set(change: Partial<FormState>): void;
  problemOf(field: string): string | null;
}): React.JSX.Element {
  const { t } = useTranslation();
  const folder = state.workspace === '' ? undefined : state.workspace;
  return (
    <>
      <div className="flex flex-col gap-1">
        <WorkflowFolder
          label={t('workflow.runForm.folder')}
          noneLabel={t('workflow.run.noFolder')}
          value={folder}
          onChange={(chosen) => {
            set({ workspace: chosen ?? '' });
          }}
        />
        <Problem id={fieldId('workspace')} problem={problemOf('workspace')} />
      </div>
      <AgentPicker
        agent={state.agent}
        {...(folder === undefined ? {} : { folder })}
        onChange={(agent) => {
          set({ agent });
        }}
      />
      <Problem id={fieldId('model')} problem={problemOf('model') ?? problemOf('effort')} />
    </>
  );
}

function FormActions({
  starting,
  available,
  customizing,
  onCustomize,
}: {
  readonly starting: boolean;
  readonly available: boolean;
  readonly customizing: boolean;
  onCustomize(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const run = starting ? t('workflow.runForm.starting') : t('workflow.runForm.run');
  return (
    <div className="flex flex-wrap gap-2">
      <Button type="submit" disabled={starting || !available}>
        {run}
      </Button>
      <Button type="button" variant="outline" disabled={customizing} onClick={onCustomize}>
        {t('workflow.runForm.customize')}
      </Button>
    </div>
  );
}

/** The fields of a run, without its inputs — what "Customize" sends (D-76). */
function withoutInputs(fields: TemplateFields): Omit<TemplateFields, 'inputs'> {
  return Object.fromEntries(Object.entries(fields).filter(([name]) => name !== 'inputs')) as Omit<
    TemplateFields,
    'inputs'
  >;
}

/** The budget of the run — only for an engine that reports cost (S-180). */
function BudgetField({
  value,
  problem,
  onChange,
}: {
  readonly value: string;
  readonly problem: string | null;
  onChange(value: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const id = fieldId('budgetUsd');
  return (
    <Field id={id} label={t('workflow.runForm.budget')} problem={problem}>
      <input
        id={id}
        className={FIELD}
        type="number"
        inputMode="decimal"
        min={0}
        step="0.01"
        placeholder={t('workflow.runForm.budgetEmpty')}
        value={value}
        aria-invalid={problem !== null}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/** A labelled field, with why the backend refused it. */
function Field({
  id,
  label,
  problem,
  children,
}: {
  readonly id: string;
  readonly label: string;
  readonly problem: string | null;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="flex flex-col gap-1" data-field={id}>
      <label htmlFor={id} className="font-medium">
        {label}
      </label>
      {children}
      <Problem id={id} problem={problem} />
    </div>
  );
}

/** Why the backend refused a field — focusable, so a field with no control of its own gets the focus. */
function Problem({
  id,
  problem,
}: {
  readonly id: string;
  readonly problem: string | null;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  return problem === null ? null : (
    <span
      id={`${id}-problem`}
      role="alert"
      tabIndex={-1}
      data-problem=""
      className="text-destructive"
    >
      {t(RULE_KEYS[problem] ?? 'workflow.runRule.type')}
    </span>
  );
}

/** One input of the model: a path inside the folder, a list, or a text. */
function InputField({
  entry,
  folder,
  problem,
  onChange,
}: {
  readonly entry: InputValue;
  readonly folder: string | null;
  readonly problem: string | null;
  onChange(entry: InputValue): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { input } = entry;
  const id = fieldId(`inputs.${input.name}`);
  const label = input.required
    ? t('workflow.run.required', { label: t(input.labelKey) })
    : t(input.labelKey);
  return (
    <Field id={id} label={label} problem={problem}>
      {entry.kind === 'list' ? (
        <ListField
          id={id}
          items={entry.value}
          invalid={problem !== null}
          onChange={(value) => onChange({ ...entry, value })}
        />
      ) : (
        <TextInput
          id={id}
          entry={entry}
          folder={folder}
          invalid={problem !== null}
          onChange={onChange}
        />
      )}
    </Field>
  );
}

/** A text input of the model: a path is a file or folder of the folder chosen (S-178). */
function TextInput({
  id,
  entry,
  folder,
  invalid,
  onChange,
}: {
  readonly id: string;
  readonly entry: Extract<InputValue, { kind: 'text' }>;
  readonly folder: string | null;
  readonly invalid: boolean;
  onChange(entry: InputValue): void;
}): React.JSX.Element {
  return entry.input.type === 'path' ? (
    <SpecField
      id={id}
      folder={folder}
      value={entry.value}
      invalid={invalid}
      onChange={(value) => onChange({ ...entry, value })}
    />
  ) : (
    <input
      id={id}
      className={FIELD}
      aria-invalid={invalid}
      value={entry.value}
      onChange={(event) => onChange({ ...entry, value: event.target.value })}
    />
  );
}
