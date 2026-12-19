import { useTranslation } from 'react-i18next';
import type { WorkflowSummary } from '@remote-claude/contracts';

import { RowMenu } from '@/shared/components/RowMenu';
import { SelectableTableRow } from '@/shared/components/SelectableTableRow';
import { SelectCell } from '@/shared/components/SelectCell';
import { SelectColumnHeader } from '@/shared/components/SelectColumnHeader';
import { Button } from '@/shared/components/ui/button';
import { useClock } from '@/shared/hooks/useClock';
import type { Selection } from '@/shared/hooks/useSelection';
import { agoFrom } from '@/shared/lib/relative-time';
import { cn } from '@/shared/lib/utils';
import { keyOf, RUN_STATUS_KEYS } from '../lib/labels';
import { primaryActionOf, workflowRowActions } from '../lib/workflow-actions';
import type { WorkflowRowHandlers } from '../lib/workflow-actions';
import { stateOf } from '../lib/workflow-state';
import { WorkflowScheduleCell } from './WorkflowScheduleView';
import { WorkflowStateChip } from './WorkflowStateChip';

export interface WorkflowsTableProps {
  readonly workflows: readonly WorkflowSummary[];
  readonly selection: Selection;
  readonly handlers: WorkflowRowHandlers;
  /** The workflow the list was opened to show (plan 34, B-30). */
  readonly highlight: string | undefined;
  onOpenRun(runId: string): void;
}

/** The last run leaves the list when it is narrow — the help open, a phone —, before the name does. */
const LAST_RUN_CELL = 'hidden w-44 @2xl:table-cell';

/** The schedule leaves first: it is a line of its own only where the list has room for it. */
const SCHEDULE_CELL = 'hidden w-60 @3xl:table-cell';

/** The button of the state leaves it last of all: the `⋯` has the same action. */
const PRIMARY_BUTTON = 'hidden whitespace-nowrap @md:inline-flex';

/**
 * The workflows, one line each (plan 32, D-85, S-268): the name opens the editor, the state is a
 * chip, and the row shows one button — what its state asks for —, with everything else in its `⋯` and
 * in its context menu. It never scrolls sideways: the columns leave by the width of the list itself.
 */
export function WorkflowsTable({
  workflows,
  selection,
  handlers,
  highlight,
  onOpenRun,
}: WorkflowsTableProps): React.JSX.Element {
  const { t } = useTranslation();
  const ids = workflows.map((workflow) => workflow.id);
  const chosen = ids.filter((id) => selection.ids.has(id)).length;
  const all = chosen === ids.length;

  return (
    <div className="@container">
      <table className="w-full table-fixed text-ui">
        <caption className="sr-only">{t('workflow.list.caption')}</caption>
        <thead>
          <tr className="border-b border-border text-left text-ui-sm text-muted-foreground">
            <SelectColumnHeader
              label={t('workflow.list.select')}
              allSelected={all}
              someSelected={chosen > 0}
              onSelectAll={() => {
                if (all) {
                  selection.clear();
                } else {
                  selection.selectAll(ids);
                }
              }}
            />
            <th scope="col" className="p-2 font-medium">
              {t('workflow.list.name')}
            </th>
            <th scope="col" className="w-28 p-2 font-medium @lg:w-44">
              {t('workflow.list.state')}
            </th>
            <th scope="col" className={cn('p-2 font-medium', SCHEDULE_CELL)}>
              {t('workflow.list.schedule')}
            </th>
            <th scope="col" className={cn('p-2 font-medium', LAST_RUN_CELL)}>
              {t('workflow.list.lastRun')}
            </th>
            <th scope="col" className="w-14 p-2 @md:w-48">
              <span className="sr-only">{t('workflow.list.actions')}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {workflows.map((workflow) => (
            <WorkflowRow
              key={workflow.id}
              workflow={workflow}
              highlighted={workflow.id === highlight}
              checked={selection.ids.has(workflow.id)}
              handlers={handlers}
              onToggle={(shiftKey) => {
                selection.toggle(workflow.id, { shiftKey, rowIds: ids });
              }}
              onOpenRun={onOpenRun}
            />
          ))}
        </tbody>
      </table>
    </div>
  );
}

interface WorkflowRowProps {
  readonly workflow: WorkflowSummary;
  readonly highlighted: boolean;
  readonly checked: boolean;
  readonly handlers: WorkflowRowHandlers;
  onToggle(shiftKey: boolean): void;
  onOpenRun(runId: string): void;
}

function WorkflowRow({
  workflow,
  highlighted,
  checked,
  handlers,
  onToggle,
  onOpenRun,
}: WorkflowRowProps): React.JSX.Element {
  const { t } = useTranslation();
  const actions = workflowRowActions(workflow, handlers);
  const primary = primaryActionOf(workflow, actions);
  const menu = t('workflow.list.rowMenu', { name: workflow.name });

  return (
    <SelectableTableRow
      ariaLabel={menu}
      actions={actions}
      current={highlighted}
      className={cn(
        'border-b border-border last:border-b-0 hover:bg-accent/50',
        highlighted && 'bg-accent',
      )}
    >
      <SelectCell
        ariaLabel={t('workflow.list.selectOne', { name: workflow.name })}
        checked={checked}
        onToggle={onToggle}
      />
      <th scope="row" className="p-2 text-left font-medium">
        <WorkflowName workflow={workflow} onEdit={handlers.onEdit} />
        <ConflictBadge workflow={workflow} />
      </th>
      <td className="p-2">
        <WorkflowStateChip state={stateOf(workflow)} />
      </td>
      <td className={cn('p-2 text-ui-sm', SCHEDULE_CELL)}>
        <WorkflowScheduleCell schedule={workflow.schedule} />
      </td>
      <td className={cn('p-2 text-ui-sm', LAST_RUN_CELL)}>
        <LastRun run={workflow.lastRun} onOpenRun={onOpenRun} />
      </td>
      <td className="p-2">
        <div className="flex items-center justify-end gap-1">
          {primary !== undefined && (
            <Button size="sm" variant="outline" className={PRIMARY_BUTTON} onClick={primary.run}>
              <primary.icon className="size-4 shrink-0" aria-hidden />
              {t(primary.labelKey)}
            </Button>
          )}
          <RowMenu label={menu} actions={actions} />
        </div>
      </td>
    </SelectableTableRow>
  );
}

/** The name — the way into the editor, where there is one. */
function WorkflowName({
  workflow,
  onEdit,
}: {
  readonly workflow: WorkflowSummary;
  readonly onEdit: WorkflowRowHandlers['onEdit'];
}): React.JSX.Element {
  if (onEdit === undefined) {
    return <span className="break-words">{workflow.name}</span>;
  }
  return (
    <button
      type="button"
      className="min-h-touch max-w-full text-left font-medium break-words underline-offset-2 hover:underline md:min-h-0"
      onClick={() => {
        onEdit(workflow);
      }}
    >
      {workflow.name}
    </button>
  );
}

/** How the last run ended, as the way to it, and how long ago it started — or that none did. */
function LastRun({
  run,
  onOpenRun,
}: {
  readonly run: WorkflowSummary['lastRun'];
  onOpenRun(runId: string): void;
}): React.JSX.Element {
  const { t, i18n } = useTranslation();
  const now = useClock(false);
  if (run === null) {
    return <span className="text-muted-foreground">{t('workflow.list.neverRan')}</span>;
  }
  return (
    <span className="flex flex-col items-start">
      <button
        type="button"
        className="underline underline-offset-2"
        onClick={() => {
          onOpenRun(run.id);
        }}
      >
        {t(keyOf(RUN_STATUS_KEYS, run.status, 'workflow.runStatus.unknown'))}
      </button>
      {run.startedAt !== null && (
        <time dateTime={run.startedAt} className="text-muted-foreground">
          {agoFrom(run.startedAt, new Date(now), i18n.language)}
        </time>
      )}
    </span>
  );
}

/**
 * The workflows this one wanted the same request with (plan 35, B-22, D-11, S-109): none of them
 * answered it — the person did. Said beside its name, with what to do about it.
 */
function ConflictBadge({
  workflow,
}: {
  readonly workflow: WorkflowSummary;
}): React.JSX.Element | null {
  const { t } = useTranslation();
  const others = workflow.conflictsWith ?? [];
  if (others.length === 0) {
    return null;
  }
  const names = others.map((other) => other.workflowName).join(', ');
  return (
    <span
      role="note"
      title={t('workflow.conflict.why')}
      className="ml-2 rounded border border-border px-1 text-ui-xs font-normal"
    >
      {t('workflow.conflict.badge', { workflows: names })}
    </span>
  );
}
