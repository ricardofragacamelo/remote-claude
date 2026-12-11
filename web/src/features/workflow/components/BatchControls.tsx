import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunItem } from '@remote-claude/contracts';

import { ConfirmFooterButtons } from '@/shared/components/ConfirmFooterButtons';
import type { ConfirmFooterKeys } from '@/shared/components/ConfirmFooterButtons';
import { DestructiveConfirmFooter } from '@/shared/components/DestructiveConfirmFooter';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { batchName } from '../lib/batches';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { ITEM_CONTROL_KEYS, keyOf } from '../lib/labels';
import type { ItemControl } from '../types/workflow';

/** The states a batch can be skipped from — before it runs, or stopped (S-94). */
const SKIPPABLE: ReadonlySet<string> = new Set(['pending', 'blocked', 'failed']);

/** The states of a run a batch can be repeated in (S-95). */
const HALTED: ReadonlySet<string> = new Set(['paused', 'stopped']);

/** The states of a run a batch can be taken over in (S-88). */
const TAKEABLE_RUN: ReadonlySet<string> = new Set(['paused', 'failed']);

/** The states of a batch with nothing left to take over. */
const FINISHED: ReadonlySet<string> = new Set(['done', 'skipped']);

/** Whether the last control of the run took a batch over — what a hand back answers (S-195). */
function takenOver(run: WorkflowRun): boolean {
  const last = run.remediations
    .filter((entry) => entry.errorSeq === null || entry.action === 'takeOver')
    .at(-1);
  return last?.action === 'item.takeover' || last?.action === 'takeOver';
}

/**
 * The controls a batch offers where it is — the backend still has the last word (`409`): skip before
 * it runs, repeat with the run paused or stopped, take over a paused or failed run's batch, hand it
 * back once taken (plan 34, B-17, B-32).
 */
export function controlsOfBatch(run: WorkflowRun, item: WorkflowRunItem): readonly ItemControl[] {
  if (run.origin === 'imported') {
    return [];
  }
  return ITEM_RULES.filter(([, applies]) => applies(run, item)).map(([control]) => control);
}

/** Whether a person holds [item] of [run] — taken over, the run paused for it. */
function held(run: WorkflowRun, item: WorkflowRunItem): boolean {
  return takenOver(run) && run.status === 'paused' && item.status === 'blocked';
}

/** When each control of a batch applies, in the order the buttons show. */
const ITEM_RULES: readonly (readonly [
  ItemControl,
  (run: WorkflowRun, item: WorkflowRunItem) => boolean,
])[] = [
  ['skip', (run, item) => SKIPPABLE.has(item.status) && run.status !== 'succeeded'],
  ['retry', (run, item) => HALTED.has(run.status) && item.status !== 'pending'],
  [
    'takeover',
    (run, item) => !held(run, item) && TAKEABLE_RUN.has(run.status) && !FINISHED.has(item.status),
  ],
  ['handback', held],
];

interface BatchControlsProps {
  readonly run: WorkflowRun;
  readonly item: WorkflowRunItem;
  readonly controls: RunControls;
}

/** The controls of one batch: skipping and repeating are asked first (S-190); the others apply. */
export function BatchControls({
  run,
  item,
  controls,
}: BatchControlsProps): React.JSX.Element | null {
  const { t } = useTranslation();
  const [asking, setAsking] = useState<'skip' | 'retry' | null>(null);
  const offered = controlsOfBatch(run, item);
  if (offered.length === 0) {
    return null;
  }
  const apply = (control: ItemControl, revertCommit = false): void => {
    controls.item.mutate(
      { index: item.index, control, revertCommit },
      { onSettled: () => setAsking(null) },
    );
  };

  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={t('workflow.itemControl.label')}>
      {offered.map((control) => (
        <Button
          key={control}
          variant={control === 'skip' ? 'destructive' : 'outline'}
          disabled={controls.item.isPending}
          onClick={() => {
            if (control === 'skip' || control === 'retry') {
              setAsking(control);
            } else {
              apply(control);
            }
          }}
        >
          {t(keyOf(ITEM_CONTROL_KEYS, control, 'workflow.itemControl.unknown'))}
        </Button>
      ))}
      {asking === 'skip' && (
        <SkipDialog
          name={batchName(item)}
          pending={controls.item.isPending}
          onClose={() => setAsking(null)}
          onConfirm={() => apply('skip')}
        />
      )}
      {asking === 'retry' && (
        <RetryDialog
          name={batchName(item)}
          pending={controls.item.isPending}
          committed={item.commit !== null && item.commit.reverted !== true}
          onClose={() => setAsking(null)}
          onConfirm={(revert) => apply('retry', revert)}
        />
      )}
    </div>
  );
}

/** The words of the footer of a repeat asked first — named in full for the i18n check. */
const RETRY_KEYS: ConfirmFooterKeys = {
  cancel: 'workflow.itemControl.cancel',
  confirm: 'workflow.itemControl.retry',
  busy: 'workflow.itemControl.applying',
};

/** Skipping is asked first, and says the batches that wait for this one are skipped too (S-190). */
function SkipDialog({
  name,
  pending,
  onClose,
  onConfirm,
}: {
  readonly name: string;
  readonly pending: boolean;
  onClose(): void;
  onConfirm(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const keep = useRef<HTMLButtonElement>(null);
  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.itemControl.skipTitle', { name })}
      description={t('workflow.itemControl.skipDependents')}
      footer={
        <DestructiveConfirmFooter
          keepRef={keep}
          pending={pending}
          keepLabel={t('workflow.itemControl.cancel')}
          confirmLabel={t('workflow.itemControl.skip')}
          pendingLabel={t('workflow.itemControl.applying')}
          onCancel={onClose}
          onConfirm={onConfirm}
        />
      }
    />
  );
}

/** Repeating is asked first, offering to take its commit back before (S-190, S-116). */
function RetryDialog({
  name,
  committed,
  pending,
  onClose,
  onConfirm,
}: {
  readonly name: string;
  readonly committed: boolean;
  readonly pending: boolean;
  onClose(): void;
  onConfirm(revert: boolean): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const [revert, setRevert] = useState(committed);
  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.itemControl.retryTitle', { name })}
      description={t('workflow.itemControl.retryDescription')}
      footer={
        <ConfirmFooterButtons
          keys={RETRY_KEYS}
          busy={pending}
          onCancel={onClose}
          onConfirm={() => onConfirm(committed && revert)}
        />
      }
    >
      {committed && (
        <label className="flex items-center gap-2 text-ui-sm">
          <input
            type="checkbox"
            checked={revert}
            onChange={(event) => setRevert(event.target.checked)}
          />
          {t('workflow.itemControl.revertCommit')}
        </label>
      )}
    </DialogFrame>
  );
}
