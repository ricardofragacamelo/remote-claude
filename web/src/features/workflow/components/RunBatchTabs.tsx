import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowCommit, WorkflowRun, WorkflowRunItem } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { TabsContent } from '@/shared/components/ui/tabs';
import { spentText } from '../lib/run-text';
import { batchName, costOf, stepsOf } from '../lib/batches';
import type { RunAndBatches } from '../lib/batches';
import { HandoffNote } from './BatchDetail';
import { EvidenceDialog } from './EvidenceDialog';
import type { RunEvidence } from './EvidenceDialog';

/** The note of each batch, in order (plan 34, B-31, S-183). */
export function RunNotes({
  batches,
}: {
  readonly batches: readonly WorkflowRunItem[];
}): React.JSX.Element {
  const { t } = useTranslation();
  const noted = batches.filter((item) => item.handoff !== null);
  if (noted.length === 0) {
    return <p className="text-ui-sm">{t('workflow.notes.none')}</p>;
  }
  return (
    <ul className="flex flex-col gap-3 text-ui-sm">
      {noted.map((item) => (
        <li key={`${String(item.loopSeq)}-${String(item.index)}`} className="flex flex-col gap-1">
          <h4 className="font-semibold">{batchName(item)}</h4>
          {item.handoff !== null && <HandoffNote handoff={item.handoff} />}
        </li>
      ))}
    </ul>
  );
}

/** The commits the batches left, each with its diff, and the diff of the whole branch (S-183). */
export function RunCommits({ run, batches }: RunAndBatches): React.JSX.Element {
  const { t } = useTranslation();
  const [evidence, setEvidence] = useState<RunEvidence | null>(null);
  const committed = batches.flatMap((item) =>
    item.commit === null ? [] : [{ item, commit: item.commit }],
  );
  return (
    <div className="flex flex-col gap-2 text-ui-sm">
      {committed.length === 0 ? (
        <p>{t('workflow.commits.none')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {committed.map(({ item, commit }) => (
            <CommitLine
              key={`${String(item.loopSeq)}-${String(item.index)}`}
              item={item}
              commit={commit}
              onDiff={setEvidence}
            />
          ))}
        </ul>
      )}
      <Button
        variant="outline"
        className="self-start"
        onClick={() => setEvidence({ kind: 'diff', item: null })}
      >
        {t('workflow.evidence.seeBranch')}
      </Button>
      {evidence !== null && (
        <EvidenceDialog runId={run.id} evidence={evidence} onClose={() => setEvidence(null)} />
      )}
    </div>
  );
}

function CommitLine({
  item,
  commit,
  onDiff,
}: {
  readonly item: WorkflowRunItem;
  readonly commit: WorkflowCommit;
  onDiff(evidence: RunEvidence): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const short = commit.sha.slice(0, 7);
  return (
    <li className="flex flex-wrap items-center gap-2">
      <span className="font-mono">{short}</span>
      <span>{batchName(item)}</span>
      <span className="text-muted-foreground">{commit.branch}</span>
      {commit.reverted === true ? (
        <span>{t('workflow.commits.reverted')}</span>
      ) : (
        <Button variant="outline" onClick={() => onDiff({ kind: 'diff', item: item.index })}>
          {t('workflow.evidence.seeDiff')}
        </Button>
      )}
    </li>
  );
}

/** What each batch cost, and the run against its budget (S-183). */
export function BatchCosts({ run, batches }: RunAndBatches): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col gap-1 text-ui-sm">
      {batches.map((item) => {
        const cost = costOf(stepsOf(run, item));
        return (
          <li key={`${String(item.loopSeq)}-${String(item.index)}`}>
            {cost === null
              ? t('workflow.batches.noCost', { name: batchName(item) })
              : t('workflow.batches.batchCost', {
                  name: batchName(item),
                  amount: cost,
                  unit: run.cost.unit,
                })}
          </li>
        );
      })}
      <li className="font-medium">{spentText(t, run.cost)}</li>
    </ul>
  );
}

/** What each step cost, and the run in all — a run without batches (plan 32). */
function StepCosts({ run }: { readonly run: WorkflowRun }): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <ul className="flex flex-col gap-1 text-ui-sm">
      {run.steps
        .filter((step) => step.cost !== null)
        .map((step) => (
          <li key={step.seq}>
            {t('workflow.panel.stepCost', {
              step: step.step,
              amount: step.cost,
              unit: run.cost.unit,
            })}
          </li>
        ))}
      <li className="font-medium">
        {t('workflow.panel.spentOnly', { amount: run.cost.amount, unit: run.cost.unit })}
      </li>
    </ul>
  );
}

/** The tabs only a run with batches has — notes, commits —, and the cost, by batch when it has some. */
export function RunBatchTabs({ run, batches }: RunAndBatches): React.JSX.Element {
  return (
    <>
      <TabsContent value="notes">
        <RunNotes batches={batches} />
      </TabsContent>
      <TabsContent value="commits">
        <RunCommits run={run} batches={batches} />
      </TabsContent>
      <TabsContent value="cost">
        {batches.length === 0 ? (
          <StepCosts run={run} />
        ) : (
          <BatchCosts run={run} batches={batches} />
        )}
      </TabsContent>
    </>
  );
}
