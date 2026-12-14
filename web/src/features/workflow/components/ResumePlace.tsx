import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun } from '@remote-claude/contracts';

import { batchesOf, batchName } from '../lib/batches';

/** The step and the batch a run resumes from, as the person chose them. */
export interface ResumePlace {
  readonly step: string;
  readonly item: string;
  setStep(step: string): void;
  setItem(item: string): void;
  /** What a remediation that resumes carries of it: the step, and the batch when one was chosen. */
  readonly request: { readonly step: string; readonly item?: number };
}

/** The choice of where to resume, beginning at [step] and its batch [item] ('' for none). */
export function useResumePlace(step: string, item: string): ResumePlace {
  const [chosenStep, setStep] = useState(step);
  const [chosenItem, setItem] = useState(item);
  return {
    step: chosenStep,
    item: chosenItem,
    setStep,
    setItem,
    request: { step: chosenStep, ...(chosenItem === '' ? {} : { item: Number(chosenItem) }) },
  };
}

/**
 * Where to resume a run from (plan 34, D-30; plan 36, B-25): a step of the run, and a batch when it
 * has batches.
 */
export function ResumePlaceFields({
  run,
  place,
}: {
  readonly run: WorkflowRun;
  readonly place: ResumePlace;
}): React.JSX.Element {
  const { t } = useTranslation();
  const names = [...new Set(run.steps.map((step) => step.step))];
  const batches = batchesOf(run);
  return (
    <>
      <Choice
        label={t('workflow.resume.step')}
        value={place.step}
        options={names.map((name) => [name, name] as const)}
        onChange={place.setStep}
      />
      {batches.length > 0 && (
        <Choice
          label={t('workflow.resume.batch')}
          value={place.item}
          options={[
            ['', t('workflow.resume.noBatch')] as const,
            ...batches.map((batch) => [String(batch.index), batchName(batch)] as const),
          ]}
          onChange={place.setItem}
        />
      )}
    </>
  );
}

/** A labelled choice among [options], each a value and its words. */
export function Choice({
  label,
  value,
  options,
  onChange,
}: {
  readonly label: string;
  readonly value: string;
  readonly options: readonly (readonly [string, string])[];
  onChange(value: string): void;
}): React.JSX.Element {
  return (
    <label className="flex flex-col gap-1">
      {label}
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {options.map(([option, words]) => (
          <option key={option} value={option}>
            {words}
          </option>
        ))}
      </select>
    </label>
  );
}
