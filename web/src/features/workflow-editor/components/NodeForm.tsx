import { useId, useState } from 'react';
import { CircleHelp } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowAction, WorkflowActionField } from '@remote-claude/contracts';

import { WorkflowFolder } from '@/features/workflow';
import { Button } from '@/shared/components/ui/button';
import { catalogText } from '../lib/catalog-text';
import { fieldProblem } from '../lib/field-values';
import type { FieldProblem } from '../lib/field-values';

export interface NodeFormProps {
  readonly step: string;
  readonly action: WorkflowAction;
  /** The values the step writes now, by field — read from the text. */
  readonly values: Readonly<Record<string, unknown>>;
  /** What a template completes with: the steps that run before this one, the inputs declared (S-72). */
  readonly before: readonly string[];
  readonly inputs: readonly string[];
  /** The capabilities of the engine of this step — a field that needs one it lacks says so (S-75). */
  readonly capabilities: readonly string[];
  /** The engine the step names, if any — the sentence names it by `{agent}`, from the directory (S-75). */
  readonly engine: string | null;
  /** A field changed: the value, already checked — `undefined` takes it out (S-71). */
  onChange(field: string, value: unknown): void;
  onRename(name: string): void;
}

/** The words of a problem of a field — named in full for the check of the catalogues. */
const PROBLEMS: Readonly<Record<FieldProblem, string>> = {
  required: 'workflowEditor.form.required',
  duration: 'workflowEditor.form.duration',
  number: 'workflowEditor.form.number',
  ceiling: 'workflowEditor.form.ceiling',
};

function asText(value: unknown): string {
  if (value === undefined || value === null) {
    return '';
  }
  return typeof value === 'string' ? value : JSON.stringify(value);
}

/** What a control is given: the field, its value as text, and how it commits one. */
interface ControlProps {
  readonly id: string;
  readonly field: WorkflowActionField;
  readonly value: unknown;
  readonly invalid: boolean;
  readonly completions: readonly string[];
  commit(value: unknown): void;
}

function EnumControl({ id, field, value, commit }: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <select
      id={id}
      value={asText(value)}
      onChange={(event) => {
        commit(event.target.value);
      }}
      className="rounded border bg-background px-2 py-1"
    >
      <option value="">{t('workflowEditor.form.none')}</option>
      {field.options.map((option) => (
        <option key={option} value={option}>
          {option}
        </option>
      ))}
    </select>
  );
}

function BooleanControl({ id, value, commit }: ControlProps): React.JSX.Element {
  return (
    <input
      id={id}
      type="checkbox"
      checked={value === true}
      onChange={(event) => {
        commit(event.target.checked);
      }}
    />
  );
}

function PathControl({ field, value, commit }: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <WorkflowFolder
      label={catalogText(t, field.labelKey)}
      noneLabel={t('workflowEditor.form.noFolder')}
      value={typeof value === 'string' && value !== '' ? value : undefined}
      onChange={(folder) => {
        commit(folder ?? '');
      }}
    />
  );
}

/** A line of text — a number read as one; a template completed with the paths it may read. */
function TextControl({
  id,
  field,
  value,
  invalid,
  completions,
  commit,
}: ControlProps): React.JSX.Element {
  const shown = asText(value);
  const [draft, setDraft] = useState(shown);
  const [seen, setSeen] = useState(shown);
  const [writing, setWriting] = useState(false);
  // The text changed elsewhere — undone, written in the text, proposed: the field follows it, unless
  // someone is writing in it, whose words stay until they leave it (plan 40, S-71).
  if (shown !== seen) {
    setSeen(shown);
    if (!writing) {
      setDraft(shown);
    }
  }
  const list = field.type === 'template' ? `${id}-list` : undefined;
  return (
    <>
      <input
        id={id}
        type={field.type === 'number' ? 'number' : 'text'}
        value={draft}
        list={list}
        aria-invalid={invalid}
        onFocus={() => {
          setWriting(true);
        }}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={() => {
          setWriting(false);
          commit(field.type === 'number' && draft !== '' ? Number(draft) : draft);
        }}
        className="min-w-0 rounded border bg-background px-2 py-1"
      />
      {list !== undefined && (
        <datalist id={list}>
          {completions.map((option) => (
            <option key={option} value={option} />
          ))}
        </datalist>
      )}
    </>
  );
}

/** A value the form does not draw — a list, a map, the `next` —, shown as the text writes it. */
function WrittenControl({ id, value }: ControlProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <p id={id} className="rounded bg-muted px-2 py-1 font-code text-ui-xs">
      {asText(value) || t('workflowEditor.form.inText')}
    </p>
  );
}

/** The control each type of field is drawn with (S-70). */
const CONTROLS: Readonly<
  Partial<Record<WorkflowActionField['type'], (props: ControlProps) => React.JSX.Element>>
> = {
  enum: EnumControl,
  boolean: BooleanControl,
  path: PathControl,
  text: TextControl,
  template: TextControl,
  number: TextControl,
  duration: TextControl,
  engine: TextControl,
  items: TextControl,
};

/** What a row of a field needs of its form — the step's, or the top of the text's (plan 40, B-14). */
export type FieldRowContext = Pick<
  NodeFormProps,
  'values' | 'before' | 'inputs' | 'capabilities' | 'engine' | 'onChange'
>;

/** One field of a form: its label, its help, its control, and what is wrong with its value. */
export function FieldRow({
  field,
  props,
}: {
  readonly field: WorkflowActionField;
  readonly props: FieldRowContext;
}): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const [problem, setProblem] = useState<FieldProblem | null>(null);
  const [helping, setHelping] = useState(false);
  const label = catalogText(t, field.labelKey);
  const Control = CONTROLS[field.type] ?? WrittenControl;
  const lacking = field.capability !== null && !props.capabilities.includes(field.capability);
  const commit = (next: unknown): void => {
    const found = fieldProblem(field, next);
    setProblem(found);
    if (found === null) {
      props.onChange(field.name, next === '' ? undefined : next);
    }
  };
  return (
    <div className="flex flex-col gap-1" data-field={field.name}>
      <div className="flex items-center gap-1">
        {field.type !== 'path' && (
          <label htmlFor={id} className="font-ui-strong">
            {field.required ? t('workflowEditor.form.requiredLabel', { label }) : label}
          </label>
        )}
        <Button
          variant="outline"
          aria-label={t('workflowEditor.form.help', { field: label })}
          aria-expanded={helping}
          onClick={() => {
            setHelping(!helping);
          }}
        >
          <CircleHelp aria-hidden className="size-3.5" />
        </Button>
      </div>
      {helping && <p className="text-muted-foreground">{catalogText(t, field.helpKey)}</p>}
      <Control
        id={id}
        field={field}
        value={props.values[field.name]}
        invalid={problem !== null}
        completions={[
          ...props.before.map((step) => `{{ steps.${step}.output }}`),
          ...props.inputs.map((input) => `{{ inputs.${input} }}`),
        ]}
        commit={commit}
      />
      {problem !== null && (
        <p role="alert" className="text-destructive">
          {t(PROBLEMS[problem], { field: label, max: field.max ?? 0 })}
        </p>
      )}
      {lacking && (
        <p role="note" className="text-warning">
          {t('workflowEditor.form.capability', { engine: props.engine })}
        </p>
      )}
    </div>
  );
}

/**
 * The form of the chosen step (plan 36, B-15): its name, then one control per field of its action,
 * from the catalogue, each with the (?) of its help; a value is checked before it reaches the text
 * (S-74), and a change rewrites only that value (S-71).
 */
export function NodeForm(props: NodeFormProps): React.JSX.Element {
  const { t } = useTranslation();
  const [name, setName] = useState(props.step);
  const nameId = useId();
  return (
    <form
      aria-label={t('workflowEditor.form.title', { step: props.step })}
      className="flex flex-col gap-3 text-ui-sm"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      <div className="flex flex-col gap-1">
        <label htmlFor={nameId} className="font-ui-strong">
          {t('workflowEditor.form.name')}
        </label>
        <input
          id={nameId}
          value={name}
          onChange={(event) => {
            setName(event.target.value);
          }}
          onBlur={() => {
            if (name !== props.step) {
              props.onRename(name);
            }
          }}
          className="rounded border bg-background px-2 py-1"
        />
      </div>
      {props.action.fields
        .filter((field) => !['next', 'steps'].includes(field.name))
        .map((field) => (
          <FieldRow key={`${props.step}:${field.name}`} field={field} props={props} />
        ))}
    </form>
  );
}
