import { useId, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { parse, stringify } from 'yaml';
import type { WorkflowActionField, WorkflowIssue } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { catalogText } from '../lib/catalog-text';
import { FieldRow } from './NodeForm';

/** The kinds of field written as their YAML in the form: a structure, never one value (plan 40, D-20). */
const STRUCTURED: ReadonlySet<string> = new Set(['object', 'list', 'condition', 'output', 'items']);

/**
 * A field that holds a structure — the inputs, the limits, the trigger… —, written as its YAML: read
 * when the field is left, and a text that does not read is said and changes nothing (plan 40, D-20).
 */
function StructuredField({
  field,
  value,
  onChange,
}: {
  readonly field: WorkflowActionField;
  readonly value: unknown;
  onChange(field: string, value: unknown): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const id = useId();
  const written = value === undefined ? '' : stringify(value).trimEnd();
  const [draft, setDraft] = useState(written);
  const [broken, setBroken] = useState(false);
  const leave = (): void => {
    if (draft === written) {
      return;
    }
    try {
      const read: unknown = draft.trim() === '' ? undefined : parse(draft);
      setBroken(false);
      onChange(field.name, read);
    } catch {
      setBroken(true);
    }
  };
  return (
    <div className="flex flex-col gap-1" data-field={field.name}>
      <label htmlFor={id} className="font-ui-strong">
        {catalogText(t, field.labelKey)}
      </label>
      <p className="text-muted-foreground">{catalogText(t, field.helpKey)}</p>
      <textarea
        id={id}
        value={draft}
        rows={Math.min(12, Math.max(3, draft.split('\n').length + 1))}
        spellCheck={false}
        aria-invalid={broken}
        onChange={(event) => {
          setDraft(event.target.value);
        }}
        onBlur={leave}
        className="rounded border bg-background px-2 py-1 font-code text-ui-xs"
      />
      {broken && (
        <p role="alert" className="text-destructive">
          {t('workflowEditor.config.notYaml')}
        </p>
      )}
    </div>
  );
}

/** A section of the mode Configuration. */
type Section =
  'general' | 'trigger' | 'inputs' | 'engine' | 'limits' | 'checks' | 'notices' | 'other';

/** The sections of the mode Configuration, and the fields of the top each holds (plan 40, D-11). */
const SECTIONS: readonly (readonly [Section, readonly string[]])[] = [
  ['general', ['name', 'description']],
  ['trigger', ['trigger']],
  ['inputs', ['inputs']],
  ['engine', ['engine', 'autonomy', 'responders']],
  ['limits', ['limits', 'runs']],
  ['checks', ['git', 'verify']],
  ['notices', ['notifyOn']],
];

/** The words of each section — named in full for the check of the catalogues. */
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
}

/** The top of [text] as values, by field — none when it does not read as a map. */
function topValues(text: string): Readonly<Record<string, unknown>> {
  try {
    const value: unknown = parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value)
      ? (value as Record<string, unknown>)
      : {};
  } catch {
    return {};
  }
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

/**
 * The mode Configuration (plan 40, B-14; D-11): the top of the text — name, description, trigger,
 * inputs, limits… — as a form, by section, with the controls a step's fields have; each change is
 * one edit of its line; the problems of a field beside it, with the certain correction; and each
 * section shows its lines in the text.
 */
export function ConfigurationPanel(props: ConfigurationPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const values = useMemo(() => topValues(props.text), [props.text]);
  const context = {
    values,
    before: [],
    inputs: inputsOf(values),
    capabilities: [],
    engine: null,
    onChange: props.onChange,
  };
  return (
    <div className="h-full overflow-y-auto">
      <form
        aria-label={t('workflowEditor.config.title')}
        className="mx-auto flex max-w-3xl flex-col gap-6 p-4 text-ui-sm"
        onSubmit={(event) => {
          event.preventDefault();
        }}
      >
        {sectionsOf(props.fields).map(({ section, fields }) => (
          <section
            key={section}
            aria-label={t(SECTION_KEYS[section])}
            className="flex flex-col gap-3 rounded-md border p-3"
          >
            <div className="flex items-center gap-2">
              <h3 className="flex-1 text-ui font-ui-strong">{t(SECTION_KEYS[section])}</h3>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  props.onShowText((fields[0] as WorkflowActionField).name);
                }}
              >
                {t('workflowEditor.node.showText')}
              </Button>
            </div>
            {fields.map((field) => (
              <div key={field.name} className="flex flex-col gap-1">
                {STRUCTURED.has(field.type) ? (
                  <StructuredField
                    // A new text of the field — an undo, an edit in the text — draws it anew.
                    key={JSON.stringify(values[field.name] ?? null)}
                    field={field}
                    value={values[field.name]}
                    onChange={props.onChange}
                  />
                ) : (
                  <FieldRow field={field} props={context} />
                )}
                {problemsOf(props.errors, field.name).map((issue) => (
                  <p
                    key={`${issue.path}:${issue.messageKey}`}
                    role="alert"
                    className="flex items-center gap-2 text-destructive"
                  >
                    {t(issue.messageKey, issue.params)}
                    {issue.fix !== undefined && (
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          props.onFix(issue);
                        }}
                      >
                        {t('workflowEditor.problems.fix')}
                      </Button>
                    )}
                  </p>
                ))}
              </div>
            ))}
          </section>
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
