import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowRun, WorkflowRunItem } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import type { RunControls } from '../hooks/useWorkflowRuns';
import { batchName, costOf, durationOf, stepsOf, verificationLine } from '../lib/batches';
import { ITEM_STATUS_KEYS, keyOf } from '../lib/labels';
import { durationText } from '../lib/run-state';
import { BatchDetail } from './BatchDetail';

export interface BatchListProps {
  readonly run: WorkflowRun;
  readonly batches: readonly WorkflowRunItem[];
  readonly controls: RunControls;
  /** When "now" is, for the duration of a batch at work. */
  readonly now: number;
  onWatchSession(session: { readonly id: string; readonly folder: string }): void;
}

/** The key of a batch among the rows. */
function keyOfBatch(item: WorkflowRunItem): string {
  return `${String(item.loopSeq)}-${String(item.index)}`;
}

/** The row headers, in order — what the arrows move between (S-198). */
function headers(list: HTMLElement | null): HTMLElement[] {
  return [...(list?.querySelectorAll<HTMLElement>('[data-batch-header]') ?? [])];
}

/** Where each key moves the focus among the row headers, by the index it is at (S-198). */
const MOVES: Readonly<Record<string, (at: number, last: number) => number>> = {
  ArrowDown: (at, last) => Math.min(at + 1, last),
  ArrowUp: (at) => Math.max(at - 1, 0),
  Home: () => 0,
  End: (_, last) => last,
};

/** The arrow keys over the rows: up and down, the first and the last (S-198). */
function moveFocus(list: HTMLElement | null, key: string): boolean {
  const move = MOVES[key];
  if (move === undefined) {
    return false;
  }
  const all = headers(list);
  all[move(all.indexOf(document.activeElement as HTMLElement), all.length - 1)]?.focus();
  return true;
}

/**
 * One row per batch (plan 34, B-31, S-182, S-184): its state, how long it took, what it cost, how many
 * fixes, what its verification counted and its commit — `Enter` or a click opens what it left. The
 * arrows move between the rows (S-198).
 */
export function BatchList({
  run,
  batches,
  controls,
  now,
  onWatchSession,
}: BatchListProps): React.JSX.Element {
  const { t } = useTranslation();
  const list = useRef<HTMLUListElement>(null);
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());

  const toggle = (key: string): void => {
    const next = new Set(open);
    if (!next.delete(key)) {
      next.add(key);
    }
    setOpen(next);
  };

  return (
    <ul
      ref={list}
      aria-label={t('workflow.batches.label')}
      className="flex flex-col gap-1 text-ui-sm"
    >
      {batches.map((item) => {
        const key = keyOfBatch(item);
        const expanded = open.has(key);
        return (
          <li key={key} className="rounded border border-border" data-batch={item.index}>
            <BatchRow
              run={run}
              item={item}
              now={now}
              expanded={expanded}
              onToggle={() => toggle(key)}
              onMove={(move) => moveFocus(list.current, move)}
            />
            {expanded && (
              <BatchDetail
                run={run}
                item={item}
                controls={controls}
                onWatchSession={onWatchSession}
              />
            )}
          </li>
        );
      })}
    </ul>
  );
}

interface BatchRowProps {
  readonly run: WorkflowRun;
  readonly item: WorkflowRunItem;
  readonly now: number;
  readonly expanded: boolean;
  onToggle(): void;
  /** An arrow, `Home` or `End` pressed on the row — whether it moved the focus. */
  onMove(key: string): boolean;
}

/** The head of a batch: what a glance needs, in one line that wraps on a narrow screen. */
function BatchRow({
  run,
  item,
  now,
  expanded,
  onToggle,
  onMove,
}: BatchRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const cost = costOf(stepsOf(run, item));
  const verified = verificationLine(item);
  return (
    <button
      type="button"
      data-batch-header=""
      aria-expanded={expanded}
      className="flex w-full flex-wrap items-center gap-x-3 gap-y-1 p-2 text-left"
      onClick={onToggle}
      onKeyDown={(event) => {
        if (onMove(event.key)) {
          event.preventDefault();
        }
      }}
    >
      <span className="min-w-0 flex-1 truncate font-medium">{batchName(item)}</span>
      <span
        data-status={item.status}
        className={cn(item.status === 'failed' && 'text-destructive')}
      >
        {t(keyOf(ITEM_STATUS_KEYS, item.status, 'workflow.itemStatus.unknown'))}
      </span>
      <span>{durationText(durationOf(item, now))}</span>
      {cost !== null && (
        <span>{t('workflow.batches.cost', { amount: cost, unit: run.cost.unit })}</span>
      )}
      <span>{t('workflow.batches.attempts', { count: item.attempts })}</span>
      {verified !== null && <span className="max-w-full truncate">{verified}</span>}
      {item.commit !== null && (
        <span className={cn('font-mono', item.commit.reverted === true && 'line-through')}>
          {item.commit.sha.slice(0, 7)}
        </span>
      )}
    </button>
  );
}
