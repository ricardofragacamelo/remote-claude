import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowVersionHead } from '@remote-claude/contracts';

import { TextDiff } from '@/features/editor';
import { Button } from '@/shared/components/ui/button';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useVersionHistory, useVersionText } from '../hooks/useVersionHistory';

export interface VersionHistoryProps {
  readonly workflowId: string;
  /** The version a restore created: the editor opens its text. */
  onRestored(version: number, text: string): void;
  /** Turning an earlier version on: the review of plan 32, against the active one (S-94). */
  onActivate(version: number): void;
}

/** Where each version came from (§17.2) — named in full for the check of the catalogues. */
const ORIGINS: Readonly<Record<WorkflowVersionHead['origin'], string>> = {
  editor: 'workflowEditor.history.editor',
  import: 'workflowEditor.history.import',
  template: 'workflowEditor.history.template',
  restore: 'workflowEditor.history.restore',
};

/** The diff of two versions chosen, the older on the left. */
function VersionDiff({
  workflowId,
  pair,
}: {
  readonly workflowId: string;
  readonly pair: readonly [number, number];
}): React.JSX.Element {
  const { t } = useTranslation();
  const [older, newer] = [Math.min(...pair), Math.max(...pair)];
  const left = useVersionText(workflowId, older);
  const right = useVersionText(workflowId, newer);
  if (left === null || right === null) {
    return <p role="status">{t('workflowEditor.history.loading')}</p>;
  }
  return (
    <div className="h-72">
      <TextDiff
        original={left}
        modified={right}
        language="yaml"
        originalLabel={t('workflowEditor.history.version', { number: older })}
        modifiedLabel={t('workflowEditor.history.version', { number: newer })}
      />
    </div>
  );
}

/**
 * The versions of a workflow (plan 36, B-19; proposal §16.2): the newest first, each with its number,
 * when, who, where it came from, whether it is the active one and how many runs used it (S-91); two
 * chosen show their diff (S-92) — none to choose with one version only (S-95); restore makes the next
 * version with that text, inactive (S-93); activate opens the review against the active one (S-94).
 */
export function VersionHistory(props: VersionHistoryProps): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const history = useVersionHistory(props.workflowId);
  const [chosen, setChosen] = useState<readonly number[]>([]);
  const items = history.list.data?.items ?? [];
  const active = history.list.data?.activeVersion ?? null;

  if (history.list.data === undefined) {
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

  const toggle = (number: number): void => {
    setChosen((current) =>
      current.includes(number)
        ? current.filter((each) => each !== number)
        : [...current, number].slice(-2),
    );
  };

  return (
    <section
      aria-label={t('workflowEditor.history.title')}
      className="flex flex-col gap-2 p-3 text-ui-sm"
    >
      <h2 className="font-ui-strong">{t('workflowEditor.history.title')}</h2>
      {items.length > 1 && (
        <p className="text-muted-foreground">{t('workflowEditor.history.choose')}</p>
      )}
      <ol className="flex flex-col gap-1">
        {items.map((head) => (
          <li
            key={head.number}
            data-version={head.number}
            className="flex flex-wrap items-center gap-2 rounded border p-2"
          >
            {items.length > 1 && (
              <input
                type="checkbox"
                aria-label={t('workflowEditor.history.compare', { number: head.number })}
                checked={chosen.includes(head.number)}
                onChange={() => {
                  toggle(head.number);
                }}
              />
            )}
            <span className="font-ui-strong">
              {t('workflowEditor.history.version', { number: head.number })}
            </span>
            {head.number === active && (
              <span className="rounded bg-primary px-1 text-primary-foreground">
                {t('workflowEditor.history.active')}
              </span>
            )}
            <span>{new Date(head.createdAt).toLocaleString(i18n.language)}</span>
            <span>{head.createdBy}</span>
            <span>{t(ORIGINS[head.origin])}</span>
            <span className="text-muted-foreground">
              {t('workflowEditor.history.runs', { count: head.runs ?? 0 })}
            </span>
            <span className="ml-auto flex gap-1">
              <Button
                variant="outline"
                disabled={history.restore.isPending}
                onClick={() => {
                  history.restore.mutate(head.number, {
                    onSuccess: (detail) => {
                      props.onRestored(detail.latest.head.number, detail.latest.source);
                    },
                  });
                }}
              >
                {t('workflowEditor.history.restoreAction')}
              </Button>
              {head.number !== active && head.valid && (
                <Button
                  variant="outline"
                  onClick={() => {
                    props.onActivate(head.number);
                  }}
                >
                  {t('workflowEditor.history.activate')}
                </Button>
              )}
            </span>
          </li>
        ))}
      </ol>
      {chosen.length === 2 && (
        <VersionDiff
          workflowId={props.workflowId}
          pair={[chosen[0] as number, chosen[1] as number]}
        />
      )}
    </section>
  );
}
