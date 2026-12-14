import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowDryRun, WorkflowOutlineInputsItem } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { ErrorState } from '@/shared/components/ErrorState';
import type { DryRunState } from '../hooks/useDryRun';

export interface DryRunPanelProps {
  /** The inputs the text declares — the form is drawn from them, pre-filled with their `example`. */
  readonly inputs: readonly WorkflowOutlineInputsItem[];
  readonly test: DryRunState;
  /** Runs the test of the text on screen with these inputs. */
  onRun(inputs: Readonly<Record<string, unknown>>): void;
}

/** A value of the form as the input's type reads it: a list is one item per line. */
function valueOf(input: WorkflowOutlineInputsItem, text: string): unknown {
  if (input.type === 'list') {
    return text
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line !== '');
  }
  if (input.type === 'number') {
    return text === '' ? undefined : Number(text);
  }
  if (input.type === 'boolean') {
    return text === 'true';
  }
  return text === '' ? undefined : text;
}

/** The first value the form shows: the example, else the default. */
function initialOf(input: WorkflowOutlineInputsItem): string {
  return input.example ?? input.defaultValue ?? '';
}

function InputField({
  input,
  value,
  onChange,
}: {
  readonly input: WorkflowOutlineInputsItem;
  readonly value: string;
  onChange(value: string): void;
}): React.JSX.Element {
  const change = (event: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>): void => {
    onChange(event.target.value);
  };
  const look = 'rounded border bg-background px-2 py-1 font-normal';
  // The label holds its control: the list is one item per line.
  return (
    <label className="flex flex-col gap-1 font-ui-strong">
      {input.label}
      {input.type === 'list' ? (
        <textarea value={value} rows={3} onChange={change} className={look} />
      ) : (
        <input value={value} onChange={change} className={look} />
      )}
    </label>
  );
}

/** The steps the test went through, each with its batch and the text it would send. */
function PathList({ result }: { readonly result: WorkflowDryRun }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <ol aria-label={t('workflowEditor.test.path')} className="flex flex-col gap-1">
      {result.path.map((step) => (
        <li key={step.index} data-step={step.step} className="rounded border p-2">
          <p className="font-ui-strong">
            {step.label === null
              ? step.step
              : t('workflowEditor.test.inBatch', { step: step.step, batch: step.label })}
          </p>
          {step.prompt !== null && (
            <pre className="whitespace-pre-wrap font-code text-ui-xs">{step.prompt}</pre>
          )}
          {step.errors.map((error) => (
            <p key={error.messageKey} className="text-destructive">
              {t(error.messageKey, error.params)}
            </p>
          ))}
        </li>
      ))}
    </ol>
  );
}

/** Where the test stopped: the branches to pick from, and "always the first" (D-12). */
function Pending({
  result,
  test,
}: {
  readonly result: WorkflowDryRun;
  readonly test: DryRunState;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const pending = result.pending;
  if (pending === null) {
    return null;
  }
  return (
    <section
      aria-label={t('workflowEditor.test.choose')}
      className="flex flex-col gap-1 rounded border border-warning p-2"
    >
      <p>{t('workflowEditor.test.stopped', { step: pending.step })}</p>
      {pending.options.map((option) => (
        <Button
          key={option.branch}
          variant="outline"
          disabled={test.busy}
          onClick={() => {
            test.choose({ key: pending.key, branch: option.branch });
          }}
        >
          {option.condition === null
            ? t('workflowEditor.test.otherwise', { to: option.to })
            : t('workflowEditor.test.branch', { to: option.to, condition: option.condition })}
        </Button>
      ))}
      <Button disabled={test.busy} onClick={test.first}>
        {t('workflowEditor.test.first')}
      </Button>
    </section>
  );
}

/**
 * "Test" (plan 36, B-21; proposal §16.2): the form of the inputs, pre-filled with their `example`;
 * the path the flow would take, step by step with its prompt, also highlighted on the canvas; the
 * choice where it stops (S-100, S-105). Nothing runs, nothing is sent, nothing is recorded — the panel
 * says so.
 */
export function DryRunPanel({ inputs, test, onRun }: DryRunPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const [values, setValues] = useState<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(inputs.map((input) => [input.name, initialOf(input)])),
  );
  return (
    <section
      aria-label={t('workflowEditor.test.title')}
      className="flex flex-col gap-2 p-3 text-ui-sm"
    >
      <h2 className="font-ui-strong">{t('workflowEditor.test.title')}</h2>
      <p className="text-muted-foreground">{t('workflowEditor.test.noEffect')}</p>
      {inputs.map((input) => (
        <InputField
          key={input.name}
          input={input}
          value={values[input.name] ?? ''}
          onChange={(value) => {
            setValues((current) => ({ ...current, [input.name]: value }));
          }}
        />
      ))}
      <Button
        disabled={test.busy}
        onClick={() => {
          onRun(
            Object.fromEntries(
              inputs
                .map((input) => [input.name, valueOf(input, values[input.name] ?? '')] as const)
                .filter(([, value]) => value !== undefined),
            ),
          );
        }}
      >
        {t('workflowEditor.test.run')}
      </Button>
      {test.error !== null && <ErrorState error={test.error} />}
      {test.result !== null && (
        <>
          {test.result.status === 'finished' && (
            <p role="status">
              {test.result.end === 'fail'
                ? t('workflowEditor.test.failed', { reason: test.result.reason ?? '' })
                : t('workflowEditor.test.ended')}
            </p>
          )}
          <Pending result={test.result} test={test} />
          <PathList result={test.result} />
        </>
      )}
    </section>
  );
}
