import { useId, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowAction, WorkflowActionField } from '@remote-claude/contracts';

import { AccordionSection } from '@/shared/components/AccordionSection';
import { Badge } from '@/shared/components/Badge';
import { InfoTip } from '@/shared/components/InfoTip';
import { cn } from '@/shared/lib/utils';
import { CONTROL, controlBorder } from './fields/controls';
import { FieldEditor } from './fields/FieldEditor';
import type { FieldContext } from './fields/FieldEditor';

export interface NodeFormProps {
  readonly step: string;
  readonly action: WorkflowAction;
  /** The values the step writes now, by field — read from the text. */
  readonly values: Readonly<Record<string, unknown>>;
  /** What the fields need of the screen: completions, steps, engines, the validator, the assistant. */
  readonly context: FieldContext;
  /** A field changed: the value, already checked — `undefined` takes it out (S-71). */
  onChange(field: string, value: unknown): void;
  onRename(name: string): void;
}

/** The sections of a step's form, in order — a field goes to the first that takes it. */
export const STEP_SECTIONS = ['essential', 'agent', 'timing', 'description', 'more'] as const;
export type StepSection = (typeof STEP_SECTIONS)[number];

/** The words of each section — named in full for the check of the catalogues. */
const SECTION_TEXT: Readonly<
  Record<StepSection, { readonly title: string; readonly help: string }>
> = {
  essential: {
    title: 'workflowEditor.section.essential',
    help: 'workflowEditor.section.essentialHelp',
  },
  agent: { title: 'workflowEditor.section.agent', help: 'workflowEditor.section.agentHelp' },
  timing: { title: 'workflowEditor.section.timing', help: 'workflowEditor.section.timingHelp' },
  description: {
    title: 'workflowEditor.section.description',
    help: 'workflowEditor.section.descriptionHelp',
  },
  more: { title: 'workflowEditor.section.more', help: 'workflowEditor.section.moreHelp' },
};

/** The fields each section takes by name, beside the required ones, which are always essential. */
const BY_NAME: Readonly<Partial<Record<StepSection, ReadonlySet<string>>>> = {
  agent: new Set([
    'engine',
    'model',
    'effort',
    'permissions',
    'allow',
    'output',
    'resume',
    'waitFor',
    'closeAfter',
  ]),
  timing: new Set([
    'timeout',
    'holdFor',
    'maxVisits',
    'maxIterations',
    'onError',
    'onExhausted',
    'remediations',
    'retries',
    'respondWithin',
  ]),
  description: new Set(['notes', 'description']),
};

/** The fields the form never draws: the flow of the step, which "Where it goes" edits. */
const FLOW_FIELDS: ReadonlySet<string> = new Set(['next', 'steps']);

/** The section of one field. */
export function sectionOf(field: WorkflowActionField): StepSection {
  if (field.required) return 'essential';
  const found = (['agent', 'timing', 'description'] as const).find((section) =>
    BY_NAME[section]?.has(field.name),
  );
  return found ?? 'more';
}

/** Whether a value counts as filled — what "3 of 5 filled" counts. */
const filled = (value: unknown): boolean =>
  value !== undefined &&
  value !== null &&
  value !== '' &&
  !(Array.isArray(value) && value.length === 0);

/** The name of the step, renamed when the person leaves the field (every link follows it). */
function NameField({
  step,
  onRename,
}: Pick<NodeFormProps, 'step' | 'onRename'>): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const [name, setName] = useState(step);
  const invalid = !/^[a-z][a-z0-9-]{0,63}$/.test(name);
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center gap-1">
        <label htmlFor={id} className="text-ui-sm font-ui-strong">
          {t('workflowEditor.form.name')}
        </label>
        <InfoTip
          label={t('workflowEditor.field.about', { field: t('workflowEditor.form.name') })}
          sections={[
            { heading: t('workflowEditor.field.what'), body: t('workflowEditor.form.nameHelp') },
          ]}
        />
        <Badge tone="primary" label={t('workflowEditor.field.required')} />
      </div>
      <input
        id={id}
        value={name}
        aria-invalid={invalid}
        spellCheck={false}
        className={cn(CONTROL, controlBorder(invalid), 'font-mono')}
        onChange={(event) => {
          setName(event.target.value);
        }}
        onBlur={() => {
          if (name !== step && !invalid) onRename(name);
        }}
      />
      {invalid && (
        <p role="alert" className="text-ui-xs text-destructive">
          {t('workflowEditor.form.nameInvalid')}
        </p>
      )}
    </div>
  );
}

/**
 * The form of the chosen step (web/03 · Formulários do editor de workflow): its fields by section —
 * what it must have first, the agent, time and errors, its description, the rest —, each section an
 * accordion that says how many of its fields are filled; every field drawn from the catalogue with its
 * explanation and its check, and a change rewrites only that value (S-71).
 */
export function NodeForm(props: NodeFormProps): React.JSX.Element {
  const { t } = useTranslation();
  const fields = props.action.fields.filter((field) => !FLOW_FIELDS.has(field.name));
  const [open, setOpen] = useState<ReadonlySet<StepSection>>(new Set(['essential']));
  return (
    <form
      aria-label={t('workflowEditor.form.title', { step: props.step })}
      className="flex flex-col gap-2"
      onSubmit={(event) => {
        event.preventDefault();
      }}
    >
      {STEP_SECTIONS.map((section) => {
        const own = fields.filter((field) => sectionOf(field) === section);
        if (own.length === 0 && section !== 'essential') return null;
        const done = own.filter((field) => filled(props.values[field.name])).length;
        const text = SECTION_TEXT[section];
        return (
          <AccordionSection
            key={section}
            open={open.has(section)}
            onToggle={() => {
              const next = new Set(open);
              if (next.has(section)) next.delete(section);
              else next.add(section);
              setOpen(next);
            }}
            title={t(text.title)}
            summary={t(text.help)}
            aside={
              <span className="shrink-0 text-ui-xs text-muted-foreground">
                {t('workflowEditor.section.filled', { done, total: own.length })}
              </span>
            }
          >
            <div className="flex flex-col gap-3 p-3">
              {section === 'essential' && (
                <NameField key={props.step} step={props.step} onRename={props.onRename} />
              )}
              {own.map((field) => (
                <FieldEditor
                  key={`${props.step}:${field.name}`}
                  field={field}
                  value={props.values[field.name]}
                  path={field.name}
                  context={props.context}
                  siblings={props.values}
                  onChange={(value) => {
                    props.onChange(field.name, value);
                  }}
                />
              ))}
            </div>
          </AccordionSection>
        );
      })}
    </form>
  );
}
