import { FileCode2 } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  WorkflowActionField,
  WorkflowIssue,
  WorkflowSchedule,
} from '@remote-claude/contracts';

import { AccordionSection } from '@/shared/components/AccordionSection';
import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import { agentOf, topValues } from '../lib/workflow-agent';
import { useFieldContext } from '../hooks/useFieldContext';
import { FieldEditor } from './fields/FieldEditor';

/** The kinds of field written as their YAML in the form: a structure, never one value (plan 40, D-20). */
type Section =
  'general' | 'trigger' | 'inputs' | 'engine' | 'limits' | 'checks' | 'notices' | 'other';

/** The sections of the mode Configuration, and the fields of the top each holds (plan 40, D-11). */
const SECTIONS: readonly (readonly [Section, readonly string[]])[] = [
  ['general', ['name', 'description']],
  ['trigger', ['trigger']],
  ['inputs', ['inputs']],
  ['engine', ['engine', 'model', 'effort', 'autonomy', 'responders']],
  ['limits', ['limits', 'runs']],
  ['checks', ['git', 'verify']],
  ['notices', ['notifyOn']],
];

/** The words of each section — named in full for the check of the catalogues. */
/** What each section is for — the line under its title and its tip. */
const SECTION_HELP: Readonly<Record<Section, string>> = {
  general: 'workflowEditor.config.generalHelp',
  trigger: 'workflowEditor.config.triggerHelp',
  inputs: 'workflowEditor.config.inputsHelp',
  engine: 'workflowEditor.config.engineHelp',
  limits: 'workflowEditor.config.limitsHelp',
  checks: 'workflowEditor.config.checksHelp',
  notices: 'workflowEditor.config.noticesHelp',
  other: 'workflowEditor.config.otherHelp',
};

const SECTION_KEYS: Readonly<Record<Section, string>> = {
  general: 'workflowEditor.config.general',
  trigger: 'workflowEditor.config.trigger',
  inputs: 'workflowEditor.config.inputs',
  engine: 'workflowEditor.config.engine',
  limits: 'workflowEditor.config.limits',
  checks: 'workflowEditor.config.checks',
  notices: 'workflowEditor.config.notices',
  other: 'workflowEditor.config.other',
};

export interface ConfigurationPanelProps {
  /** The fields of the top of a text, from the catalogue. */
  readonly fields: readonly WorkflowActionField[];
  readonly text: string;
  /** The problems of the text — those of a field of the top are shown beside it. */
  readonly errors: readonly WorkflowIssue[];
  /** A field changed: the value, already checked — `undefined` takes it out. */
  onChange(field: string, value: unknown): void;
  /** "Show in the text" — the text mode, on the line of [field]. */
  onShowText(field: string): void;
  onFix(issue: WorkflowIssue): void;
  /** Ask the assistant about one field of the top, by its path and its label. */
  onAskField?(path: string, label: string): void;
  /** When the active version runs next, for a `schedule` trigger (plan 37, B-16). */
  readonly schedule?: WorkflowSchedule | null;
}

/** The fields of the catalogue grouped by section, the ones no section names in "other". */
function sectionsOf(
  fields: readonly WorkflowActionField[],
): { readonly section: Section; readonly fields: readonly WorkflowActionField[] }[] {
  const named = new Set(SECTIONS.flatMap(([, names]) => names));
  const grouped = SECTIONS.map(([section, names]) => ({
    section,
    fields: fields.filter((field) => names.includes(field.name)),
  }));
  return [
    ...grouped,
    { section: 'other' as const, fields: fields.filter((field) => !named.has(field.name)) },
  ].filter((entry) => entry.fields.length > 0);
}

/** The names of the inputs the text declares — what a template of the top completes with. */
function inputsOf(values: Readonly<Record<string, unknown>>): string[] {
  const inputs = values['inputs'];
  return typeof inputs === 'object' && inputs !== null ? Object.keys(inputs) : [];
}

/** The problems of [field] — the ones whose place is the field or inside it. */
function problemsOf(errors: readonly WorkflowIssue[], field: string): WorkflowIssue[] {
  return errors.filter(
    (issue) =>
      issue.path === field ||
      issue.path.startsWith(`${field}.`) ||
      issue.path.startsWith(`${field}[`),
  );
}

/** The problems of a section that have a certain correction, each with its button. */
function Fixes({
  issues,
  onFix,
}: {
  readonly issues: readonly WorkflowIssue[];
  onFix(issue: WorkflowIssue): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const fixable = issues.filter((issue) => issue.fix !== undefined);
  if (fixable.length === 0) return null;
  return (
    <ul className="flex flex-col gap-1">
      {fixable.map((issue) => (
        <li
          key={`${issue.path}:${issue.messageKey}`}
          className="flex items-center gap-2 rounded-md border border-destructive/30 bg-destructive/10 px-2 py-1 text-ui-xs"
        >
          <span className="min-w-0 flex-1">{t(issue.messageKey, issue.params)}</span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              onFix(issue);
            }}
          >
            {t('workflowEditor.problems.fix')}
          </Button>
        </li>
      ))}
    </ul>
  );
}

/**
 * The mode Configuration (web/03 · Formulários do editor de workflow): the top of the text — name,
 * description, trigger, inputs, the agent and its autonomy, limits, git, notices — by section, each an
 * accordion with what it is for; every field, an object included, drawn with its controls, its
 * explanation and its check, and "edit as text" a click away; the problems of a field beside it.
 */
export function ConfigurationPanel(props: ConfigurationPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const values = useMemo(() => topValues(props.text), [props.text]);
  const context = useFieldContext({
    step: null,
    before: [],
    inputs: inputsOf(values),
    steps: [],
    capabilities: [],
    engine: null,
    workflow: agentOf(values),
    inherits: 'nested',
    errors: props.errors,
    schedule: props.schedule ?? null,
    ...(props.onAskField === undefined ? {} : { onAsk: props.onAskField }),
  });
  const sections = sectionsOf(props.fields);
  const [closed, setClosed] = useState<ReadonlySet<Section>>(new Set());
  return (
    <div className="h-full overflow-y-auto">
      <form
        aria-label={t('workflowEditor.config.title')}
        className="mx-auto flex max-w-3xl flex-col gap-3 p-4"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        {sections.map(({ section, fields }) => (
          <AccordionSection
            key={section}
            open={!closed.has(section)}
            onToggle={() => {
              const next = new Set(closed);
              if (next.has(section)) next.delete(section);
              else next.add(section);
              setClosed(next);
            }}
            title={t(SECTION_KEYS[section])}
            summary={t(SECTION_HELP[section])}
            aside={
              <IconButton
                label={t('workflowEditor.config.showSection', {
                  section: t(SECTION_KEYS[section]),
                })}
                icon={FileCode2}
                className="size-touch md:size-7"
                onClick={() => {
                  props.onShowText((fields[0] as WorkflowActionField).name);
                }}
              />
            }
          >
            <section aria-label={t(SECTION_KEYS[section])} className="flex flex-col gap-3 p-3">
              {fields.map((field) => (
                <div key={field.name} data-field={field.name}>
                  <FieldEditor
                    field={field}
                    value={values[field.name]}
                    path={field.name}
                    context={context}
                    siblings={values}
                    onChange={(value) => {
                      props.onChange(field.name, value);
                    }}
                  />
                </div>
              ))}
              <Fixes
                issues={fields.flatMap((field) => problemsOf(props.errors, field.name))}
                onFix={props.onFix}
              />
            </section>
          </AccordionSection>
        ))}
      </form>
    </div>
  );
}

/** The line [field] of the top is written on — the first when it is not written yet. */
export function lineOfTop(text: string, field: string): number {
  const lines = text.split('\n');
  const at = lines.findIndex((line) => line.startsWith(`${field}:`));
  return at === -1 ? 1 : at + 1;
}
