import { ArrowDown, ArrowUp, Code2, Plus, Trash2 } from 'lucide-react';
import type { TFunction } from 'i18next';
import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowActionField, WorkflowSchedule } from '@remote-claude/contracts';

import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import { cn } from '@/shared/lib/utils';
import { fieldProblem } from '../../lib/field-values';
import type { FieldProblem } from '../../lib/field-values';
import { fieldTexts, optionHelp, optionLabel } from '../../lib/field-texts';
import type { ScopeOption } from '../../lib/scope-options';
import {
  BooleanControl,
  CONTROL,
  EngineControl,
  EnumControl,
  FallbackControl,
  PathControl,
  TextControl,
  controlBorder,
} from './controls';
import type { ControlProps } from './controls';
import { EffortControl, ModelControl } from './agent-controls';
import { FieldFrame } from './FieldFrame';
import { LongTextControl } from './LongTextControl';
import { ScheduleControl } from './ScheduleControl';
import { DurationControl, TimezoneControl } from './time-controls';
import { RecipientControl, WebhookControl } from './delivery-controls';
import { TextModeEditor } from './TextModeEditor';
import type { WorkflowAgent } from '../../lib/workflow-agent';

/** What a field of a form needs of the screen around it. */
export interface FieldContext {
  /** What a template completes with: what the step may read (plan 42, B-09). */
  readonly completions: readonly ScopeOption[];
  /** The steps a fallback may go to. */
  readonly steps: readonly string[];
  /** The engines of this installation. */
  readonly engines: readonly { readonly id: string; readonly name: string }[];
  /** The capabilities of the step's engine — a field needing one it lacks says so. */
  readonly capabilities: readonly string[];
  /** The engine the step names, for that sentence. */
  readonly engineName: string | null;
  /** The installation's default engine — the agent of a session that names none, nor its workflow. */
  readonly defaultEngine: string | null;
  /** The name of [engine] on screen — the default one's for `null`. */
  agentName(engine: string | null): string;
  /**
   * The agent the workflow gives a session written at [path] — its engine, model and effort —, or
   * `null` where nothing is inherited (the top of the workflow itself).
   */
  inheritedAt(path: string): WorkflowAgent | null;
  /**
   * When the active version runs next, as the backend computed it — `null` without a schedule active
   * (plan 37, B-16): the `cron` control says it beside its reading.
   */
  readonly schedule: WorkflowSchedule | null;
  /**
   * What the validator of the workflow says of the field at `path`, translated — and of everything
   * inside it when `deep` (a field edited as text, whose inner fields are not drawn).
   */
  issuesAt(path: string, deep: boolean): readonly string[];
  /** Ask the assistant about the field at `path`; absent where there is no assistant. */
  ask?(path: string, label: string): void;
}

export interface FieldEditorProps {
  readonly field: WorkflowActionField;
  readonly value: unknown;
  /** The dotted path of the field from where the validator starts (`limits.timeout`). */
  readonly path: string;
  readonly context: FieldContext;
  readonly nested?: boolean;
  /** An element of a list or an entry of a map: its control without the field's own header. */
  readonly bare?: boolean;
  /** The other fields of the object it is one of — the model an effort is chosen for. */
  readonly siblings?: Readonly<Record<string, unknown>>;
  onChange(value: unknown): void;
}

/** The words of a problem of a field — named in full for the check of the catalogues. */
const PROBLEMS: Readonly<Record<FieldProblem, string>> = {
  required: 'workflowEditor.form.required',
  duration: 'workflowEditor.form.duration',
  number: 'workflowEditor.form.number',
  ceiling: 'workflowEditor.form.ceiling',
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A group of what a field holds, drawn inside a light card. */
function Group({ children }: { readonly children: React.ReactNode }): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-lg border border-border bg-muted/30 p-3">
      {children}
    </div>
  );
}

/** An object: one field for each of its own, each with its label, its tip and its check. */
function ObjectEditor({
  field,
  value,
  path,
  context,
  onChange,
}: FieldEditorProps): React.JSX.Element {
  const object = isRecord(value) ? value : {};
  return (
    <Group>
      {field.children.map((child) => (
        <FieldEditor
          key={child.name}
          field={child}
          value={object[child.name]}
          path={`${path}.${child.name}`}
          context={context}
          nested
          siblings={object}
          onChange={(next) => {
            const updated = { ...object, [child.name]: next };
            if (next === undefined) delete updated[child.name];
            onChange(Object.keys(updated).length === 0 ? undefined : updated);
          }}
        />
      ))}
    </Group>
  );
}

/**
 * One of several shapes, told apart by one field (`on`, for a trigger): the kind, chosen from a list
 * with what each does, then the fields of that kind. Changing the kind keeps the fields both share.
 */
function UnionEditor(props: FieldEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const { field, value, path, context, onChange } = props;
  const key = field.discriminator as string;
  const object = isRecord(value) ? value : {};
  const chosen = typeof object[key] === 'string' ? (object[key] as string) : '';
  const variant = field.children.find((each) => each.options.includes(chosen)) ?? null;
  const values = field.children.flatMap((each) => each.options);
  return (
    <Group>
      <label htmlFor={id} className="text-ui-sm font-ui-strong">
        {t('workflowEditor.field.kind')}
      </label>
      <select
        id={id}
        value={chosen}
        className={cn(CONTROL, controlBorder(false))}
        onChange={(event) => {
          const next = field.children.find((each) => each.options.includes(event.target.value));
          const kept = Object.fromEntries(
            Object.entries(object).filter(([name]) =>
              next?.children.some((child) => child.name === name),
            ),
          );
          onChange(event.target.value === '' ? undefined : { [key]: event.target.value, ...kept });
        }}
      >
        <option value="">{t('workflowEditor.field.notChosen')}</option>
        {values.map((each) => (
          <option key={each} value={each}>
            {optionLabel(t, field.name, each)}
          </option>
        ))}
      </select>
      {chosen !== '' && (
        <p className="text-ui-xs text-muted-foreground">{optionHelp(t, field.name, chosen)}</p>
      )}
      {variant !== null && variant.children.length > 0 && (
        <ObjectEditor
          field={variant}
          value={object}
          path={path}
          context={context}
          onChange={(next) => {
            onChange({ ...(isRecord(next) ? next : {}), [key]: chosen });
          }}
        />
      )}
    </Group>
  );
}

/** A list of a fixed set: a box for each value, with what it means — never a list typed by hand. */
function ChoicesEditor({ field, value, onChange }: FieldEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const idBase = useId();
  const item = field.item as WorkflowActionField;
  const chosen = Array.isArray(value) ? value.map(String) : [];
  const unknown = chosen.filter((each) => !item.options.includes(each));
  return (
    <Group>
      <fieldset className="grid gap-2 sm:grid-cols-2">
        {item.options.map((option) => (
          <div key={option} className="flex items-start gap-2 text-ui-sm">
            <input
              id={`${idBase}-${option}`}
              type="checkbox"
              className="mt-0.5 size-4"
              checked={chosen.includes(option)}
              onChange={(event) => {
                const next = event.target.checked
                  ? [
                      ...item.options.filter((each) => chosen.includes(each) || each === option),
                      ...unknown,
                    ]
                  : chosen.filter((each) => each !== option);
                onChange(next.length === 0 ? undefined : next);
              }}
            />
            <label htmlFor={`${idBase}-${option}`} className="flex flex-col">
              <span className="font-ui-strong">{optionLabel(t, item.name, option)}</span>
              <span className="text-ui-xs text-muted-foreground">
                {optionHelp(t, item.name, option)}
              </span>
            </label>
          </div>
        ))}
      </fieldset>
    </Group>
  );
}

/** A list of anything else: each element its own editor, added, removed and moved. */
function ListEditor({
  field,
  value,
  path,
  context,
  onChange,
}: FieldEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const item = field.item as WorkflowActionField;
  const items = Array.isArray(value) ? value : [];
  const put = (next: unknown[]): void => {
    onChange(next.length === 0 ? undefined : next);
  };
  return (
    <Group>
      {items.length === 0 && (
        <p className="text-ui-xs text-muted-foreground">{t('workflowEditor.field.emptyList')}</p>
      )}
      {items.map((element, index) => (
        <div key={index} className="flex min-w-0 items-start gap-1">
          <div className="min-w-0 flex-1">
            <FieldEditor
              field={{ ...item, required: false }}
              value={element}
              path={`${path}.${String(index)}`}
              context={context}
              nested
              bare
              onChange={(next) => {
                put(
                  items
                    .map((each, at) => (at === index ? next : each))
                    .filter((each) => each !== undefined),
                );
              }}
            />
          </div>
          <span className="flex shrink-0 items-center">
            <IconButton
              label={t('workflowEditor.field.moveUp')}
              icon={ArrowUp}
              disabled={index === 0}
              onClick={() => {
                const next = [...items];
                [next[index - 1], next[index]] = [next[index], next[index - 1]];
                put(next);
              }}
            />
            <IconButton
              label={t('workflowEditor.field.moveDown')}
              icon={ArrowDown}
              disabled={index === items.length - 1}
              onClick={() => {
                const next = [...items];
                [next[index + 1], next[index]] = [next[index], next[index + 1]];
                put(next);
              }}
            />
            <IconButton
              label={t('workflowEditor.field.removeItem')}
              icon={Trash2}
              onClick={() => {
                put(items.filter((_each, at) => at !== index));
              }}
            />
          </span>
        </div>
      ))}
      <Button
        size="sm"
        variant="outline"
        className="self-start"
        disabled={field.max !== null && items.length >= field.max}
        onClick={() => {
          put([...items, item.type === 'object' ? {} : '']);
        }}
      >
        <Plus className="size-4" aria-hidden />
        {t('workflowEditor.field.addItem')}
      </Button>
    </Group>
  );
}

/** A map: a name for each entry, and the entry's own editor — added and removed. */
function MapEditor({ field, value, path, context, onChange }: FieldEditorProps): React.JSX.Element {
  const { t } = useTranslation();
  const entry = field.entry as WorkflowActionField;
  const map = isRecord(value) ? value : {};
  const [newName, setNewName] = useState('');
  const put = (next: Record<string, unknown>): void => {
    onChange(Object.keys(next).length === 0 ? undefined : next);
  };
  const taken = newName.trim() !== '' && newName.trim() in map;
  return (
    <Group>
      {Object.entries(map).map(([name, each]) => (
        <div
          key={name}
          className="flex min-w-0 flex-col gap-1 rounded-md border border-border bg-background p-2"
        >
          <div className="flex items-center gap-2">
            <code className="truncate rounded bg-muted px-1.5 py-0.5 font-mono text-ui-xs">
              {name}
            </code>
            <IconButton
              label={t('workflowEditor.field.removeEntry', { name })}
              icon={Trash2}
              className="ml-auto"
              onClick={() => {
                const next = { ...map };
                delete next[name];
                put(next);
              }}
            />
          </div>
          <FieldEditor
            field={{ ...entry, required: false }}
            value={each}
            path={`${path}.${name}`}
            context={context}
            nested
            bare
            onChange={(next) => {
              put({ ...map, [name]: next ?? {} });
            }}
          />
        </div>
      ))}
      <div className="flex items-center gap-2">
        <input
          aria-label={t('workflowEditor.field.entryName')}
          placeholder={t('workflowEditor.field.entryName')}
          value={newName}
          aria-invalid={taken}
          className={cn(CONTROL, controlBorder(taken), 'font-mono')}
          onChange={(event) => {
            setNewName(event.target.value);
          }}
        />
        <Button
          size="sm"
          variant="outline"
          disabled={newName.trim() === '' || taken}
          onClick={() => {
            put({ ...map, [newName.trim()]: entry.type === 'object' ? {} : '' });
            setNewName('');
          }}
        >
          <Plus className="size-4" aria-hidden />
          {t('workflowEditor.field.addEntry')}
        </Button>
      </div>
      {taken && (
        <p className="text-ui-xs text-destructive">{t('workflowEditor.field.entryTaken')}</p>
      )}
    </Group>
  );
}

/** How a field that holds other values is drawn, by its shape; `null` for a leaf. */
type Structure = 'map' | 'choices' | 'list' | 'object' | 'union';

function structureOf(field: WorkflowActionField): Structure | null {
  if (field.type === 'union' && field.discriminator !== null) return 'union';
  if (field.type === 'map' && field.entry !== null) return 'map';
  if (field.type === 'list' && field.item !== null) {
    return field.item.type === 'enum' ? 'choices' : 'list';
  }
  return field.children.length > 0 && field.type !== 'fallback' ? 'object' : null;
}

/** The editor of a structure. */
function StructureEditor({
  structure,
  ...props
}: FieldEditorProps & { readonly structure: Structure }): React.JSX.Element {
  switch (structure) {
    case 'map':
      return <MapEditor {...props} />;
    case 'choices':
      return <ChoicesEditor {...props} />;
    case 'list':
      return <ListEditor {...props} />;
    case 'object':
      return <ObjectEditor {...props} />;
    case 'union':
      return <UnionEditor {...props} />;
  }
}

/** "Edit as text" and back, for a field that holds other values. */
function TextToggle({
  asText,
  onToggle,
}: {
  readonly asText: boolean;
  onToggle(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <IconButton
      label={asText ? t('workflowEditor.field.editVisual') : t('workflowEditor.field.editText')}
      icon={Code2}
      aria-pressed={asText}
      className="size-touch md:size-6"
      onClick={onToggle}
    />
  );
}

const LEAVES: Readonly<
  Partial<Record<WorkflowActionField['type'], (props: ControlProps) => React.JSX.Element>>
> = {
  enum: EnumControl,
  permissions: EnumControl,
  boolean: BooleanControl,
  path: PathControl,
  duration: DurationControl,
  timezone: TimezoneControl,
  webhook: WebhookControl,
  recipient: RecipientControl,
};

/** The control of a leaf, with what the screen around it gives it. */
function LeafControl({
  props,
  context,
}: {
  readonly props: ControlProps;
  readonly context: FieldContext;
}): React.JSX.Element | null {
  const { field } = props;
  const Leaf = LEAVES[field.type];
  if (Leaf !== undefined) return <Leaf {...props} />;
  const Contextual = CONTEXTUAL[field.type];
  if (Contextual !== undefined) return <Contextual props={props} context={context} />;
  if (['text', 'template', 'number', 'items'].includes(field.type)) {
    return <TextControl {...props} completions={context.completions} />;
  }
  return null;
}

/** The control of a leaf that needs something of the screen around it. */
type Contextual = (of: {
  readonly props: ControlProps;
  readonly context: FieldContext;
}) => React.JSX.Element;

const CONTEXTUAL: Readonly<Partial<Record<WorkflowActionField['type'], Contextual>>> = {
  engine: ({ props, context }) => <EngineControl {...props} engines={context.engines} />,
  fallback: ({ props, context }) => <FallbackControl {...props} steps={context.steps} />,
  longText: ({ props }) => <LongTextControl {...props} />,
  longTemplate: ({ props, context }) => (
    <LongTextControl {...props} completions={context.completions} />
  ),
  model: ({ props, context }) => <ModelControl {...props} context={context} />,
  effort: ({ props, context }) => <EffortControl {...props} context={context} />,
  cron: ({ props, context }) => <ScheduleControl {...props} active={context.schedule} />,
};

/**
 * One field of any step or of the configuration, drawn from what the catalogue says of it — a control
 * for a value, a group for an object, boxes for a list of a fixed set, items for a list or a map —, each
 * with its explanation and its check; and, for what holds other values, "edit as text".
 */
/** Everything one field shows, worked out once: its texts, its control or structure, its messages. */
function useField(props: FieldEditorProps) {
  const { t } = useTranslation();
  const id = useId();
  const { field, value, path, context, onChange } = props;
  const { label, help } = fieldTexts(t, field);
  const [problem, setProblem] = useState<FieldProblem | null>(null);
  const [asText, setAsText] = useState(false);
  const structure = structureOf(field);
  const commit = (next: unknown): void => {
    const found = fieldProblem(field, next);
    setProblem(found);
    if (found === null) onChange(next);
  };
  const control =
    structure === null
      ? LeafControl({
          props: {
            id,
            field,
            value,
            invalid: problem !== null,
            commit,
            siblings: props.siblings,
            path,
          },
          context,
        })
      : null;
  const objectInALeaf =
    structure === null && field.type !== 'fallback' && typeof value === 'object' && value !== null;
  const textual = asText || (structure === null && (control === null || objectInALeaf));
  const messages = messagesOf(t, { field, label, problem, context, path, textual });
  const controlId = control !== null && !textual ? id : null;
  return { label, help, structure, control, textual, asText, setAsText, controlId, ...messages };
}

/** "Ask the assistant" for a field of the top of a form — never for one inside a group. */
function askOf(props: FieldEditorProps, label: string): { onAsk?: () => void } {
  const ask = props.context.ask;
  return ask === undefined || props.nested === true ? {} : { onAsk: () => ask(props.path, label) };
}

/**
 * One field of any step or of the configuration, drawn from what the catalogue says of it — a control
 * for a value, a group for an object, boxes for a list of a fixed set, items for a list or a map, a
 * kind and its fields for a union —, each with its explanation and its check; and "edit as text".
 */
export function FieldEditor(props: FieldEditorProps): React.JSX.Element {
  const field = useField(props);
  const body = (
    <FieldBody
      props={props}
      structure={field.structure}
      control={field.control}
      textual={field.textual}
      label={field.label}
    />
  );
  if (props.bare === true) {
    return (
      <BareField problems={field.problems} label={field.label} controlId={field.controlId}>
        {body}
      </BareField>
    );
  }
  return (
    <FieldFrame
      controlId={field.controlId}
      label={field.label}
      help={field.help}
      required={props.field.required}
      problems={field.problems}
      nested={props.nested === true}
      note={field.note}
      {...askOf(props, field.label)}
      actions={
        field.structure !== null && (
          <TextToggle
            asText={field.asText}
            onToggle={() => {
              field.setAsText(!field.asText);
            }}
          />
        )
      }
    >
      {body}
    </FieldFrame>
  );
}

/** An element of a list or an entry of a map: the control and what is wrong with it, no header. */
function BareField({
  problems,
  label,
  controlId,
  children,
}: {
  readonly problems: readonly string[];
  readonly label: string;
  readonly controlId: string | null;
  readonly children: React.ReactNode;
}): React.JSX.Element {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      {controlId !== null && (
        <label htmlFor={controlId} className="sr-only">
          {label}
        </label>
      )}
      {children}
      {problems.map((problem) => (
        <p key={problem} role="alert" className="text-ui-xs text-destructive">
          {problem}
        </p>
      ))}
    </div>
  );
}

/** What is said under a field: its own check, the validator's, and a capability its engine lacks. */
function messagesOf(
  t: TFunction,
  of: {
    readonly field: WorkflowActionField;
    readonly label: string;
    readonly problem: FieldProblem | null;
    readonly context: FieldContext;
    readonly path: string;
    readonly textual: boolean;
  },
): { readonly problems: readonly string[]; readonly note: string | null } {
  const { field, label, problem, context } = of;
  const own = problem === null ? [] : [t(PROBLEMS[problem], { field: label, max: field.max ?? 0 })];
  const lacking = field.capability !== null && !context.capabilities.includes(field.capability);
  return {
    problems: [...own, ...context.issuesAt(of.path, of.textual)],
    note: lacking ? t('workflowEditor.form.capability', { engine: context.engineName }) : null,
  };
}

/** What a field shows: its text, its structure's editor, or its control. */
function FieldBody({
  props,
  structure,
  control,
  textual,
  label,
}: {
  readonly props: FieldEditorProps;
  readonly structure: Structure | null;
  readonly control: React.JSX.Element | null;
  readonly textual: boolean;
  readonly label: string;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (textual) {
    return (
      <TextModeEditor
        value={props.value}
        label={label}
        hint={structure === null ? t('workflowEditor.field.textOnly') : null}
        onChange={props.onChange}
      />
    );
  }
  return structure === null ? control : <StructureEditor {...props} structure={structure} />;
}
