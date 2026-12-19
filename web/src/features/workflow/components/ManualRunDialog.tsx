import { useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowOutlineInputsItem } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { useStartRun } from '../hooks/useWorkflowRuns';
import { ErrorLine } from './ErrorLine';
import { WorkflowFolder } from './FolderFields';

export interface ManualRunDialogProps {
  readonly workflowId: string;
  readonly name: string;
  readonly inputs: readonly WorkflowOutlineInputsItem[];
  /** A run that started — never one held by the global switch, which the dialog says itself. */
  onStarted(runId: string): void;
  onClose(): void;
  /** What the screen says under the form of [inputs] — the estimate of the editor (plan 42, B-17). */
  readonly estimate?: (inputs: Readonly<Record<string, unknown>>) => ReactNode;
}

/** What each refusal of a field says — named in full so the i18n check sees each key. */
const RULE_KEYS: Readonly<Record<string, string>> = {
  required: 'workflow.runRule.required',
  unknown: 'workflow.runRule.unknown',
  // More items than a run takes (plan 34, S-23).
  maxItems: 'workflow.runRule.maxItems',
};

function ruleKey(rule: string): string {
  return RULE_KEYS[rule] ?? 'workflow.runRule.type';
}

/** What a field holds, as the person typed it, read as the input's type asks. */
function valueOf(input: WorkflowOutlineInputsItem, raw: string): unknown {
  if (raw === '') {
    return undefined;
  }
  switch (input.type) {
    case 'number':
      return Number(raw);
    case 'boolean':
      return raw === 'true';
    case 'list':
      return raw
        .split('\n')
        .map((line) => line.trim())
        .filter((line) => line !== '');
    default:
      return raw;
  }
}

/** The inputs as the route takes them: what was left empty is left out, for the default. */
function inputsOf(
  inputs: readonly WorkflowOutlineInputsItem[],
  values: Readonly<Record<string, string>>,
): Record<string, unknown> {
  return Object.fromEntries(
    inputs.flatMap((input) => {
      const value = valueOf(input, values[input.name] ?? '');
      return value === undefined ? [] : [[input.name, value]];
    }),
  );
}

/**
 * A run by hand (plan 32, B-37): the form is drawn from the workflow's `inputs` — text, number, yes or
 * no, a choice, a list one per line, a folder from the allowed ones —, with each default and example
 * (S-195); the fields the backend refused are marked with why (S-196). With the workflows paused the
 * run is held, not started: the dialog stays and says so (S-228).
 */
export function ManualRunDialog(props: ManualRunDialogProps): React.JSX.Element {
  const { workflowId, name, inputs, onStarted, onClose } = props;
  const { t } = useTranslation();
  const [values, setValues] = useState<Record<string, string>>(() =>
    Object.fromEntries(inputs.map((input) => [input.name, input.defaultValue ?? ''])),
  );
  const start = useStartRun(workflowId);
  const held = start.data?.held === true;
  const problems = new Map(
    (start.error?.details ?? []).map((detail) => [detail.field, detail.rule] as const),
  );

  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.run.title', { name })}
      description={t('workflow.run.description')}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {held ? t('workflow.run.close') : t('workflow.run.cancel')}
          </Button>
          <Button
            disabled={start.isPending || held}
            onClick={() => {
              start.mutate(inputsOf(inputs, values), {
                onSuccess: (started) => {
                  if (started.runId !== null) {
                    onStarted(started.runId);
                  }
                },
              });
            }}
          >
            {t('workflow.run.confirm')}
          </Button>
        </>
      }
    >
      {inputs.length === 0 && <p className="text-ui-sm">{t('workflow.run.noInputs')}</p>}
      {inputs.map((input) => (
        <InputField
          key={input.name}
          input={input}
          value={values[input.name] ?? ''}
          problem={problems.get(input.name) ?? null}
          onChange={(value) => setValues({ ...values, [input.name]: value })}
        />
      ))}
      {props.estimate?.(inputsOf(inputs, values))}
      {problems.size === 0 && <ErrorLine error={start.error} />}
      {held && (
        <p role="status" className="text-ui-sm">
          {t('workflow.run.held')}
        </p>
      )}
    </DialogFrame>
  );
}

interface InputFieldProps {
  readonly input: WorkflowOutlineInputsItem;
  readonly value: string;
  readonly problem: string | null;
  onChange(value: string): void;
}

function InputField({ input, value, problem, onChange }: InputFieldProps): React.JSX.Element {
  const { t } = useTranslation();
  const id = `workflow-input-${input.name}`;
  const hint = problem === null ? null : `${id}-problem`;
  return (
    <div className="flex flex-col gap-1 text-ui-sm">
      <label htmlFor={id}>
        {input.mandatory ? t('workflow.run.required', { label: input.label }) : input.label}
      </label>
      <InputControl id={id} input={input} value={value} hint={hint} onChange={onChange} />
      {input.example !== null && (
        <span className="text-muted-foreground">
          {t('workflow.run.example', { example: input.example })}
        </span>
      )}
      {hint !== null && (
        <span id={hint} role="alert" className="text-destructive">
          {t(ruleKey(problem ?? ''))}
        </span>
      )}
    </div>
  );
}

function InputControl({
  id,
  input,
  value,
  hint,
  onChange,
}: {
  readonly id: string;
  readonly input: WorkflowOutlineInputsItem;
  readonly value: string;
  readonly hint: string | null;
  onChange(value: string): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const common = { id, 'aria-invalid': hint !== null, 'aria-describedby': hint ?? undefined };
  if (input.type === 'path') {
    return (
      <WorkflowFolder
        label={input.label}
        noneLabel={t('workflow.run.noFolder')}
        value={value === '' ? undefined : value}
        onChange={(folder) => onChange(folder ?? '')}
      />
    );
  }
  if (input.type === 'enum' || input.type === 'boolean') {
    const options = input.type === 'boolean' ? ['true', 'false'] : input.options;
    return (
      <select {...common} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">{t('workflow.run.choose')}</option>
        {options.map((option) => (
          <option key={option} value={option}>
            {input.type === 'boolean'
              ? t(option === 'true' ? 'workflow.run.yes' : 'workflow.run.no')
              : option}
          </option>
        ))}
      </select>
    );
  }
  return input.type === 'list' ? (
    <textarea
      {...common}
      className="rounded border border-border p-1"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  ) : (
    <input
      {...common}
      type={input.type === 'number' ? 'number' : 'text'}
      className="rounded border border-border p-1"
      value={value}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}
