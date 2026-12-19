import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type {
  WorkflowActivationPeriod,
  WorkflowVersionHead,
  WorkflowVersionListPayload,
} from '@remote-claude/contracts';

import { DialogFrame } from '@/shared/components/DialogFrame';
import { Button } from '@/shared/components/ui/button';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useActivations, useVersionHistory, useVersionPair } from '../hooks/useVersionHistory';
import { VersionCompare } from './VersionCompare';

export interface VersionHistoryProps {
  readonly workflowId: string;
  /** The version a restore created: the editor opens its text. */
  onRestored(version: number, text: string): void;
  /** Turning an earlier version on: the review of plan 32, against the active one (S-94). */
  onActivate(version: number): void;
  /** The name of the workflow, for the drawing of a comparison. */
  readonly name?: string;
}

/** Where each version came from (§17.2) — named in full for the check of the catalogues. */
const ORIGINS: Readonly<Record<WorkflowVersionHead['origin'], string>> = {
  editor: 'workflowEditor.history.editor',
  import: 'workflowEditor.history.import',
  template: 'workflowEditor.history.template',
  restore: 'workflowEditor.history.restore',
};

/** Two versions chosen, side by side in a dialog: the text and the drawing (plan 42, B-19). */
function CompareDialog({
  workflowId,
  name,
  pair,
  onClose,
}: {
  readonly workflowId: string;
  readonly name: string;
  readonly pair: readonly [number, number];
  onClose(): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const versions = useVersionPair(workflowId, pair);
  return (
    <DialogFrame
      open
      wide
      onClose={onClose}
      title={t('workflowEditor.compare.title', {
        older: Math.min(...pair),
        newer: Math.max(...pair),
      })}
      description={t('workflowEditor.compare.help')}
      footer={
        <Button variant="outline" onClick={onClose}>
          {t('workflowEditor.compare.close')}
        </Button>
      }
    >
      <div className="h-[60vh] min-h-0">
        <VersionCompare {...versions} name={name} />
      </div>
    </DialogFrame>
  );
}

/** When [number] was on — "on now", or from when to when, the latest time first (S-119). */
function ActiveTimes({
  number,
  periods,
}: {
  readonly number: number;
  readonly periods: readonly WorkflowActivationPeriod[];
}): React.JSX.Element | null {
  const { t, i18n } = useTranslation();
  const mine = periods.filter((period) => period.version === number);
  const latest = mine[0];
  if (latest === undefined) {
    return null;
  }
  const day = (at: string) => new Date(at).toLocaleDateString(i18n.language);
  return (
    <span className="text-ui-xs text-muted-foreground">
      {latest.deactivatedAt === null
        ? t('workflowEditor.history.onSince', { from: day(latest.activatedAt) })
        : t('workflowEditor.history.wasOn', {
            from: day(latest.activatedAt),
            to: day(latest.deactivatedAt),
            count: mine.length,
          })}
    </span>
  );
}

/** "Back to vN": the review of the version on before the active one — only when there is one (S-116). */
function BackToPrevious({
  previous,
  onActivate,
}: {
  readonly previous: number | null;
  onActivate(version: number): void;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (previous === null) {
    return null;
  }
  return (
    <Button
      variant="outline"
      className="self-start"
      onClick={() => {
        onActivate(previous);
      }}
    >
      <Undo2 aria-hidden className="size-4" />
      {t('workflowEditor.history.back', { version: previous })}
    </Button>
  );
}

/** "Compare" two chosen versions, and the dialog of the comparison (S-111). */
function CompareChosen({
  workflowId,
  name,
  chosen,
}: {
  readonly workflowId: string;
  readonly name: string;
  readonly chosen: readonly number[];
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const [comparing, setComparing] = useState(false);
  if (chosen.length !== 2) {
    return null;
  }
  const pair = [chosen[0], chosen[1]] as [number, number];
  return (
    <>
      <Button
        variant="outline"
        onClick={() => {
          setComparing(true);
        }}
      >
        {t('workflowEditor.compare.action', { older: Math.min(...pair), newer: Math.max(...pair) })}
      </Button>
      {comparing && (
        <CompareDialog
          workflowId={workflowId}
          name={name}
          pair={pair}
          onClose={() => {
            setComparing(false);
          }}
        />
      )}
    </>
  );
}

/** [number] chosen or let go — two at most, the oldest choice leaving for a third. */
function toggled(current: readonly number[], number: number): readonly number[] {
  return current.includes(number)
    ? current.filter((each) => each !== number)
    : [...current, number].slice(-2);
}

/** One version: its number, when it was on, when and by whom it was made, and what can be done. */
function VersionRow({
  head,
  many,
  chosen,
  active,
  periods,
  restoring,
  onToggle,
  onRestore,
  onActivate,
}: {
  readonly head: WorkflowVersionListPayload['items'][number];
  readonly many: boolean;
  readonly chosen: boolean;
  readonly active: boolean;
  readonly periods: readonly WorkflowActivationPeriod[];
  readonly restoring: boolean;
  onToggle(): void;
  onRestore(): void;
  onActivate(): void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  return (
    <li data-version={head.number} className="flex flex-wrap items-center gap-2 rounded border p-2">
      {many && (
        <input
          type="checkbox"
          aria-label={t('workflowEditor.history.compare', { number: head.number })}
          checked={chosen}
          onChange={onToggle}
        />
      )}
      <span className="font-ui-strong">
        {t('workflowEditor.history.version', { number: head.number })}
      </span>
      {active && (
        <span className="rounded bg-primary px-1 text-primary-foreground">
          {t('workflowEditor.history.active')}
        </span>
      )}
      <ActiveTimes number={head.number} periods={periods} />
      <span>{new Date(head.createdAt).toLocaleString(i18n.language)}</span>
      <span>{head.createdBy}</span>
      <span>{t(ORIGINS[head.origin])}</span>
      <span className="text-muted-foreground">
        {t('workflowEditor.history.runs', { count: head.runs ?? 0 })}
      </span>
      <span className="ml-auto flex gap-1">
        <Button variant="outline" disabled={restoring} onClick={onRestore}>
          {t('workflowEditor.history.restoreAction')}
        </Button>
        {!active && head.valid && (
          <Button variant="outline" onClick={onActivate}>
            {t('workflowEditor.history.activate')}
          </Button>
        )}
      </span>
    </li>
  );
}

/**
 * The versions of a workflow (plan 36, B-19; proposal §16.2): the newest first, each with its number,
 * when, who, where it came from, whether it is the active one and how many runs used it (S-91); two
 * chosen show their diff (S-92) — none to choose with one version only (S-95); restore makes the next
 * version with that text, inactive (S-93); activate opens the review against the active one (S-94).
 */
export function VersionHistory(props: VersionHistoryProps): React.JSX.Element {
  const { t } = useTranslation();
  const history = useVersionHistory(props.workflowId);
  const [chosen, setChosen] = useState<readonly number[]>([]);
  const activations = useActivations(props.workflowId).data;
  const data = history.list.data;

  if (data === undefined) {
    return (
      <LoadStatus
        isLoading={history.list.error === null}
        error={history.list.error}
        loadingLabel={t('workflowEditor.history.loading')}
        onRetry={() => {
          void history.list.refetch();
        }}
      />
    );
  }

  const { items, activeVersion: active } = data;
  const periods = activations?.activations ?? [];
  const toggle = (number: number): void => {
    setChosen((current) => toggled(current, number));
  };

  return (
    <section
      aria-label={t('workflowEditor.history.title')}
      className="flex flex-col gap-2 p-3 text-ui-sm"
    >
      <h2 className="font-ui-strong">{t('workflowEditor.history.title')}</h2>
      <BackToPrevious previous={activations?.previous ?? null} onActivate={props.onActivate} />
      {items.length > 1 && (
        <p className="text-muted-foreground">{t('workflowEditor.history.choose')}</p>
      )}
      <ol className="flex flex-col gap-1">
        {items.map((head) => (
          <VersionRow
            key={head.number}
            head={head}
            many={items.length > 1}
            chosen={chosen.includes(head.number)}
            active={head.number === active}
            periods={periods}
            restoring={history.restore.isPending}
            onToggle={() => {
              toggle(head.number);
            }}
            onRestore={() => {
              history.restore.mutate(head.number, {
                onSuccess: (detail) => {
                  props.onRestored(detail.latest.head.number, detail.latest.source);
                },
              });
            }}
            onActivate={() => {
              props.onActivate(head.number);
            }}
          />
        ))}
      </ol>
      <CompareChosen workflowId={props.workflowId} name={props.name ?? ''} chosen={chosen} />
    </section>
  );
}
