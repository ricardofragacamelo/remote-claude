import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { Button } from '@/shared/components/ui/button';
import { batchName, errorsOf, skipReasonOf } from '../lib/batches';
import type { RunAndBatches } from '../lib/batches';
import { keyOf, REMEDIATION_KEYS, RUN_STATUS_KEYS } from '../lib/labels';
import { decisionTitle, spentText } from '../lib/run-text';
import { EvidenceDialog } from './EvidenceDialog';

export type RunReportProps = RunAndBatches;

/**
 * A run that ended, as a report (plan 34, B-31, S-185): what was done, what was skipped and why, the
 * decisions of the person and the agent's apart, the errors and how each was resolved, the cost, the
 * commits and the diff of the whole branch.
 */
export function RunReport({ run, batches }: RunReportProps): React.JSX.Element {
  const { t } = useTranslation();
  const [branch, setBranch] = useState(false);
  const done = batches.filter((item) => item.status === 'done');
  const skipped = batches.filter((item) => item.status === 'skipped');
  const failed = batches.filter((item) => item.status === 'failed');
  const commits = batches.filter((item) => item.commit !== null && item.commit.reverted !== true);

  return (
    <section
      aria-labelledby="workflow-report"
      className="flex flex-col gap-3 rounded-lg border border-border p-3 text-ui-sm"
    >
      <h3 id="workflow-report" className="text-ui-base font-semibold">
        {t('workflow.report.title', {
          status: t(keyOf(RUN_STATUS_KEYS, run.status, 'workflow.runStatus.unknown')),
        })}
      </h3>
      <ReportList
        heading={t('workflow.report.done', { count: done.length })}
        lines={done.map((item) => batchName(item))}
      />
      <ReportList
        heading={t('workflow.report.skipped', { count: skipped.length })}
        lines={skipped.map((item) => {
          const reason = skipReasonOf(run, item);
          return reason.kind === 'error'
            ? t('workflow.report.skippedAfter', {
                name: batchName(item),
                error: t(reason.error.messageKey, reason.error.params),
              })
            : t('workflow.report.skippedControl', { name: batchName(item) });
        })}
      />
      <ReportList
        heading={t('workflow.report.failed', { count: failed.length })}
        lines={failed.map((item) => batchName(item))}
      />
      <ReportDecisions run={run} batches={batches} />
      <ReportList
        heading={t('workflow.report.errors', { count: errorsOf(run.steps).length })}
        lines={errorsOf(run.steps).map(({ step, error }) => {
          const applied = run.remediations.findLast((entry) => entry.errorSeq === step.seq);
          return t(
            applied === undefined ? 'workflow.report.errorOpen' : 'workflow.report.errorResolved',
            {
              step: step.step,
              error: t(error.messageKey, error.params),
              action: t(
                keyOf(REMEDIATION_KEYS, applied?.action ?? '', 'workflow.remediation.unknown'),
              ),
            },
          );
        })}
      />
      <p>{spentText(t, run.cost)}</p>
      <ReportList
        heading={t('workflow.report.commits', { count: commits.length })}
        lines={commits.map((item) => `${item.commit?.sha.slice(0, 7) ?? ''} ${batchName(item)}`)}
      />
      {commits.length > 0 && (
        <Button variant="outline" className="self-start" onClick={() => setBranch(true)}>
          {t('workflow.evidence.seeBranch')}
        </Button>
      )}
      {branch && (
        <EvidenceDialog
          runId={run.id}
          evidence={{ kind: 'diff', item: null }}
          onClose={() => setBranch(false)}
        />
      )}
    </section>
  );
}

/** The decisions of the person, and the agent's — what each batch decided alone — apart (S-185). */
function ReportDecisions({ run, batches }: RunReportProps): React.JSX.Element {
  const { t } = useTranslation();
  const person = run.decisions.filter((decision) => decision.status === 'answered');
  const agent = batches.flatMap((item) =>
    (item.handoff?.decisionsTaken ?? []).map((text) => `${batchName(item)}: ${text}`),
  );
  const profile = run.remediations
    .filter((entry) => entry.from === 'profile')
    .map((entry) =>
      t('workflow.report.byProfile', {
        action: t(keyOf(REMEDIATION_KEYS, entry.action, 'workflow.remediation.unknown')),
      }),
    );
  return (
    <>
      <ReportList
        heading={t('workflow.report.personDecisions', { count: person.length })}
        lines={person.map((decision) => decisionTitle(t, decision))}
      />
      <ReportList
        heading={t('workflow.report.agentDecisions', { count: agent.length + profile.length })}
        lines={[...profile, ...agent]}
      />
    </>
  );
}

/** A heading and its lines — the heading alone says "none" when there are none. */
function ReportList({
  heading,
  lines,
}: {
  readonly heading: string;
  readonly lines: readonly string[];
}): React.JSX.Element {
  return (
    <div>
      <h4 className="font-medium">{heading}</h4>
      {lines.length > 0 && (
        <ul className="list-inside list-disc">
          {lines.map((line, index) => (
            <li key={`${String(index)}-${line}`} className="whitespace-pre-wrap">
              {line}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
