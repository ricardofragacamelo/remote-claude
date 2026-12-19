import { useState } from 'react';
import type { ReactNode } from 'react';
import { FlaskConical, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  WorkflowDryRun,
  WorkflowDryRunStep,
  WorkflowOutlineInputsItem,
  WorkflowTestCase,
} from '@remote-claude/contracts';

import { Badge } from '@/shared/components/Badge';
import { ErrorState } from '@/shared/components/ErrorState';
import { IconButton } from '@/shared/components/IconButton';
import { Button } from '@/shared/components/ui/button';
import type { DryRunState } from '../hooks/useDryRun';
import type { TestCaseInput, TestCases } from '../hooks/useTestCases';
import type { TestSetup } from '../hooks/useTestSetup';
import { inputsFrom, inputTextOf, initialInputOf } from '../lib/test-inputs';
import { TestCasesPanel } from './TestCasesPanel';

export interface DryRunPanelProps {
  /** The inputs the text declares — the form is drawn from them, pre-filled with their `example`. */
  readonly inputs: readonly WorkflowOutlineInputsItem[];
  readonly test: DryRunState;
  /** The steps of the text, in its order — where a test may begin, which may fail. */
  readonly steps: readonly string[];
  readonly setup: TestSetup;
  /** The test cases of the workflow (B-12). */
  readonly cases: TestCases;
  /** The text on the editor. */
  readonly text: string;
  /** What else the panel shows under the form — the estimate of the cost (plan 42, B-17). */
  readonly extra?: ReactNode;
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

/** Where the test begins, and the steps that fail in it (B-11). */
function Setup({
  steps,
  setup,
}: {
  readonly steps: readonly string[];
  readonly setup: TestSetup;
}): React.JSX.Element {
  const { t } = useTranslation();
  const addable = steps.filter((step) => !setup.failures.includes(step));
  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1 font-ui-strong">
        {t('workflowEditor.test.from')}
        <select
          value={setup.from ?? ''}
          className="rounded border bg-background px-2 py-1 font-normal"
          onChange={(event) => {
            setup.begin(event.target.value === '' ? null : event.target.value);
          }}
        >
          <option value="">{t('workflowEditor.test.fromFirst')}</option>
          {steps.map((step) => (
            <option key={step} value={step}>
              {step}
            </option>
          ))}
        </select>
      </label>
      <div className="flex flex-col gap-1">
        <span className="font-ui-strong">{t('workflowEditor.test.failures')}</span>
        <ul aria-label={t('workflowEditor.test.failures')} className="flex flex-wrap gap-1">
          {setup.failures.map((step) => (
            <li
              key={step}
              className="flex items-center gap-1 rounded-full border border-warning/40 bg-warning/10 pl-2 text-ui-xs"
            >
              {step}
              <IconButton
                icon={X}
                label={t('workflowEditor.test.unfail', { step })}
                onClick={() => {
                  setup.toggle(step);
                }}
              />
            </li>
          ))}
        </ul>
        <select
          aria-label={t('workflowEditor.test.addFailure')}
          value=""
          className="rounded border bg-background px-2 py-1"
          onChange={(event) => {
            if (event.target.value !== '') {
              setup.toggle(event.target.value);
            }
          }}
        >
          <option value="">{t('workflowEditor.test.addFailure')}</option>
          {addable.map((step) => (
            <option key={step} value={step}>
              {step}
            </option>
          ))}
        </select>
        <p className="text-ui-xs text-muted-foreground">{t('workflowEditor.test.failuresHelp')}</p>
      </div>
    </div>
  );
}

/** The marks of a step of the path: a failure the test made, and what answered it (S-72). */
function Marks({ step }: { readonly step: WorkflowDryRunStep }): React.JSX.Element | null {
  const { t } = useTranslation();
  if (step.simulated !== true) {
    return null;
  }
  return (
    <span className="flex flex-wrap gap-1">
      <Badge tone="warning" icon={FlaskConical} label={t('workflowEditor.test.simulated')} />
      {step.remediation !== null && step.remediation !== undefined && (
        <Badge label={t(`workflowEditor.testRemedy.${step.remediation}`)} />
      )}
    </span>
  );
}

/** The steps the test went through, each with its batch and the text it would send. */
function PathList({ result }: { readonly result: WorkflowDryRun }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <ol aria-label={t('workflowEditor.test.path')} className="flex flex-col gap-1">
      {result.path.map((step) => (
        <li
          key={step.index}
          data-step={step.step}
          className="flex flex-col gap-1 rounded border p-2"
        >
          <p className="font-ui-strong">
            {step.label === null
              ? step.step
              : t('workflowEditor.test.inBatch', { step: step.step, batch: step.label })}
          </p>
          <Marks step={step} />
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

/** A value for a reference no example gives (D-02, S-73): typed, and the test goes on with it. */
function ValueAnswer({
  reference,
  test,
}: {
  readonly reference: string;
  readonly test: DryRunState;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  return (
    <form
      className="flex flex-col gap-1"
      onSubmit={(event) => {
        event.preventDefault();
        test.choose({ key: reference, value });
      }}
    >
      <label className="flex flex-col gap-1">
        <span className="font-code text-ui-xs">{reference}</span>
        <input
          value={value}
          placeholder={t('workflowEditor.test.valueExample')}
          className="rounded border bg-background px-2 py-1"
          onChange={(event) => {
            setValue(event.target.value);
          }}
        />
      </label>
      <Button type="submit" variant="outline" size="sm" disabled={test.busy}>
        {t('workflowEditor.test.useValue')}
      </Button>
    </form>
  );
}

/** Where the test stopped: the branches, the values, or the remediation of a delivery (D-12, D-17). */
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
  const remedy = pending.kind === 'remediation';
  return (
    <section
      aria-label={t('workflowEditor.test.choose')}
      className="flex flex-col gap-2 rounded border border-warning p-2"
    >
      <p>
        {remedy
          ? t('workflowEditor.test.remedy', { step: pending.step })
          : t('workflowEditor.test.stopped', { step: pending.step })}
      </p>
      {(pending.missing ?? []).map((reference) => (
        <ValueAnswer key={reference} reference={reference} test={test} />
      ))}
      {pending.options.map((option) => (
        <Button
          key={option.branch}
          variant="outline"
          disabled={test.busy}
          onClick={() => {
            test.choose({ key: pending.key, branch: option.branch });
          }}
        >
          {optionText(t, option)}
        </Button>
      ))}
      <Button disabled={test.busy} onClick={test.first}>
        {t('workflowEditor.test.first')}
      </Button>
    </section>
  );
}

/** What a button of the question says: the remediation, the condition, or "otherwise". */
function optionText(
  t: ReturnType<typeof useTranslation>['t'],
  option: NonNullable<WorkflowDryRun['pending']>['options'][number],
): string {
  if (option.remediation !== null && option.remediation !== undefined) {
    return t(`workflowEditor.testRemedy.${option.remediation}`);
  }
  return option.condition === null
    ? t('workflowEditor.test.otherwise', { to: option.to })
    : t('workflowEditor.test.branch', { to: option.to, condition: option.condition });
}

/** Where the test came to: how it ended, the question where it stopped, and the path. */
function Outcome({
  result,
  test,
}: {
  readonly result: WorkflowDryRun;
  readonly test: DryRunState;
}): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      {result.status === 'finished' && (
        <p role="status">
          {result.end === 'fail'
            ? t('workflowEditor.test.failed', { reason: result.reason ?? '' })
            : t('workflowEditor.test.ended')}
        </p>
      )}
      <Pending result={result} test={test} />
      <PathList result={result} />
    </>
  );
}

/** What "Save as a case" keeps: the test asked last — or the one on the form, never run. */
function currentOf(
  test: DryRunState,
  setup: TestSetup,
  inputs: Readonly<Record<string, unknown>>,
): Omit<TestCaseInput, 'name' | 'expectedPath'> {
  const asked = test.asked;
  return asked === null
    ? { inputs, choices: [], failures: setup.failures, from: setup.from }
    : { inputs: asked.inputs, choices: asked.choices, failures: asked.failures, from: asked.from };
}

/** The way the last test went, when it reached an end — the way a case may expect (S-75). */
function pathOf(result: WorkflowDryRun | null): readonly string[] | null {
  return result?.status === 'finished' ? result.path.map((step) => step.step) : null;
}

/**
 * "Test" (plan 36, B-21; plan 42, B-11, B-12): the form of the inputs, pre-filled with their
 * `example`; where to begin and what fails; the path the flow would take, step by step with its
 * prompt and the mark of a failure the test made; the question where it stops; and the test cases.
 * Nothing runs, nothing is sent, nothing is recorded — the panel says so.
 */
export function DryRunPanel({
  inputs,
  test,
  steps,
  setup,
  cases,
  text,
  extra,
}: DryRunPanelProps): React.JSX.Element {
  const { t } = useTranslation();
  const [values, setValues] = useState<Readonly<Record<string, string>>>(() =>
    Object.fromEntries(inputs.map((input) => [input.name, initialInputOf(input)])),
  );
  const open = (testCase: WorkflowTestCase): void => {
    setValues(
      Object.fromEntries(
        inputs.map((input) => [input.name, inputTextOf(testCase.inputs[input.name])]),
      ),
    );
    setup.load(testCase.from, testCase.failures);
    test.replay(text, {
      inputs: testCase.inputs,
      from: testCase.from,
      failures: testCase.failures,
      choices: testCase.choices,
    });
  };
  return (
    <section
      aria-label={t('workflowEditor.test.title')}
      className="flex flex-col gap-2 p-3 text-ui-sm"
    >
      <div className="flex flex-col gap-0.5">
        <h2 className="font-ui-strong">{t('workflowEditor.test.title')}</h2>
        <p className="text-muted-foreground">{t('workflowEditor.test.noEffect')}</p>
      </div>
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
      <Setup steps={steps} setup={setup} />
      <Button
        disabled={test.busy}
        onClick={() => {
          test.run(text, {
            inputs: inputsFrom(inputs, values),
            from: setup.from,
            failures: setup.failures,
          });
        }}
      >
        {setup.from === null
          ? t('workflowEditor.test.run')
          : t('workflowEditor.test.runFrom', { step: setup.from })}
      </Button>
      {extra}
      {test.error !== null && <ErrorState error={test.error} />}
      {test.result !== null && <Outcome result={test.result} test={test} />}
      <TestCasesPanel
        cases={cases}
        current={currentOf(test, setup, inputsFrom(inputs, values))}
        path={pathOf(test.result)}
        text={text}
        onOpen={open}
      />
    </section>
  );
}
