import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowSummary } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { useActiveRuns } from '../hooks/useWorkflowRuns';
import { useWorkflowDetail, useWorkflows, useWorkflowVersion } from '../hooks/useWorkflows';
import { useWorkflowExport } from '../hooks/useWorkflowImport';
import { keyOf, RUN_STATUS_KEYS } from '../lib/labels';
import { ActivationDialog } from './ActivationDialog';
import { ErrorLine } from './ErrorLine';
import { ExportToDialog } from './ExportToDialog';
import { ImportDialog } from './ImportDialog';
import { ManualRunDialog } from './ManualRunDialog';
import { NewWorkflowDialog } from './NewWorkflowDialog';

export interface WorkflowsScreenProps {
  /** Saves a download — where the app asks where, or by a link to its blob. */
  onSave(blob: Blob, fileName: string): void;
  onOpenRun(runId: string): void;
  /** Opens the editor of a workflow (plan 36, B-08) — absent where there is none to open. */
  onEdit?(workflowId: string): void;
  /** A workflow just created from a model, marked in the list (plan 34, B-30). */
  readonly highlight?: string;
}

/** What a workflow is now — the badge of its row (S-188). */
export type WorkflowState = 'active' | 'pending' | 'inactive' | 'invalid';

export function stateOf(workflow: WorkflowSummary): WorkflowState {
  if (!workflow.valid && workflow.activeVersion === null) {
    return 'invalid';
  }
  if (workflow.activeVersion === null) {
    return 'inactive';
  }
  return workflow.latestVersion > workflow.activeVersion && workflow.valid ? 'pending' : 'active';
}

/** The words of each state — named in full so the i18n check sees each key. */
const STATES: Readonly<Record<WorkflowState, string>> = {
  active: 'workflow.state.active',
  pending: 'workflow.state.pending',
  inactive: 'workflow.state.inactive',
  invalid: 'workflow.state.invalid',
};

type Dialog =
  | { readonly kind: 'activate'; readonly id: string }
  | { readonly kind: 'run'; readonly workflow: WorkflowSummary }
  | { readonly kind: 'exportTo'; readonly workflow: WorkflowSummary }
  | { readonly kind: 'import'; readonly initial: 'paste' | 'upload' | 'folder' }
  | { readonly kind: 'pause' }
  | { readonly kind: 'new' };

/**
 * The workflows of the user (plan 32, B-36): each with its state — active, inactive, invalid, or a
 * new version waiting for review — and its last run; turning on (reviewed), off, running by hand,
 * importing ("New" too, by pasting — D-33), exporting one, a selection or into a folder; and the
 * global switch, which asks first and says how many runs it pauses (S-188, S-193).
 */
export function WorkflowsScreen({
  onSave,
  onOpenRun,
  onEdit,
  highlight,
}: WorkflowsScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const workflows = useWorkflows();
  const exports = useWorkflowExport();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const close = (): void => setDialog(null);

  if (workflows.error !== null) {
    return <ErrorState error={workflows.error} />;
  }
  if (workflows.list === undefined) {
    return (
      <LoadStatus
        isLoading
        error={null}
        loadingLabel={t('workflow.list.loading')}
        onRetry={() => undefined}
        rows={3}
      />
    );
  }
  const items = workflows.list.items;

  return (
    <div className="flex flex-col gap-4">
      <Toolbar
        paused={workflows.list.paused}
        held={workflows.list.held}
        selected={selected.size}
        onImport={(initial) => setDialog({ kind: 'import', initial })}
        // With an editor to open, "New" makes the workflow and opens it there (D-50); without one,
        // it is still the import on its paste tab (plan 32, D-33).
        onNew={() =>
          setDialog(onEdit === undefined ? { kind: 'import', initial: 'paste' } : { kind: 'new' })
        }
        onExportSelected={() => {
          exports.many.mutate([...selected], {
            onSuccess: (blob) => onSave(blob, 'workflows.zip'),
          });
        }}
        onSwitch={() =>
          workflows.list?.paused === true
            ? workflows.pause.mutate(false)
            : setDialog({ kind: 'pause' })
        }
      />
      <ErrorLine error={workflows.deactivate.error ?? exports.one.error ?? exports.many.error} />
      {items.length === 0 ? (
        <EmptyState title={t('workflow.list.empty')} description={t('workflow.list.emptyHelp')} />
      ) : (
        <table className="w-full text-ui-sm">
          <caption className="sr-only">{t('workflow.list.caption')}</caption>
          <thead>
            <tr>
              <th scope="col">{t('workflow.list.select')}</th>
              <th scope="col">{t('workflow.list.name')}</th>
              <th scope="col">{t('workflow.list.state')}</th>
              <th scope="col">{t('workflow.list.lastRun')}</th>
              <th scope="col">{t('workflow.list.actions')}</th>
            </tr>
          </thead>
          <tbody>
            {items.map((workflow) => (
              <WorkflowRow
                key={workflow.id}
                workflow={workflow}
                highlighted={workflow.id === highlight}
                checked={selected.has(workflow.id)}
                onToggle={() => {
                  const next = new Set(selected);
                  if (!next.delete(workflow.id)) {
                    next.add(workflow.id);
                  }
                  setSelected(next);
                }}
                onActivate={() => setDialog({ kind: 'activate', id: workflow.id })}
                onDeactivate={() => workflows.deactivate.mutate(workflow.id)}
                onRun={() => setDialog({ kind: 'run', workflow })}
                onExport={() => {
                  exports.one.mutate(workflow.id, {
                    onSuccess: (file) => onSave(file.blob, file.fileName),
                  });
                }}
                onExportTo={() => setDialog({ kind: 'exportTo', workflow })}
                onOpenRun={onOpenRun}
                {...(onEdit === undefined ? {} : { onEdit: () => onEdit(workflow.id) })}
              />
            ))}
          </tbody>
        </table>
      )}
      {dialog?.kind === 'new' && onEdit !== undefined ? (
        <NewWorkflowDialog
          onCreated={onEdit}
          onPaste={() => setDialog({ kind: 'import', initial: 'paste' })}
          onClose={close}
        />
      ) : (
        <Dialogs dialog={dialog} workflows={items} onClose={close} onOpenRun={onOpenRun} />
      )}
    </div>
  );
}

interface ToolbarProps {
  readonly paused: boolean;
  readonly held: number;
  readonly selected: number;
  onImport(initial: 'paste' | 'upload'): void;
  onNew(): void;
  onExportSelected(): void;
  onSwitch(): void;
}

function Toolbar({
  paused,
  held,
  selected,
  onImport,
  onNew,
  onExportSelected,
  onSwitch,
}: ToolbarProps): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t('workflow.list.actions')} className="flex flex-wrap gap-2">
      <Button onClick={onNew}>{t('workflow.list.new')}</Button>
      <Button variant="outline" onClick={() => onImport('upload')}>
        {t('workflow.list.import')}
      </Button>
      <Button variant="outline" disabled={selected === 0} onClick={onExportSelected}>
        {t('workflow.list.exportSelected', { count: selected })}
      </Button>
      <Button variant={paused ? 'primary' : 'outline'} aria-pressed={paused} onClick={onSwitch}>
        {paused ? t('workflow.switch.resume', { held }) : t('workflow.switch.pause')}
      </Button>
    </div>
  );
}

interface WorkflowRowProps {
  readonly workflow: WorkflowSummary;
  readonly highlighted: boolean;
  readonly checked: boolean;
  onToggle(): void;
  onActivate(): void;
  onDeactivate(): void;
  onRun(): void;
  onExport(): void;
  onExportTo(): void;
  onOpenRun(runId: string): void;
  onEdit?(): void;
}

function WorkflowRow(props: WorkflowRowProps): React.JSX.Element {
  const { workflow } = props;
  const { t } = useTranslation();
  const state = stateOf(workflow);
  return (
    <tr
      aria-current={props.highlighted ? 'true' : undefined}
      className={props.highlighted ? 'bg-accent' : undefined}
    >
      <td>
        <input
          type="checkbox"
          aria-label={t('workflow.list.selectOne', { name: workflow.name })}
          checked={props.checked}
          onChange={props.onToggle}
        />
      </td>
      <th scope="row" className="text-left font-medium">
        {workflow.name}
        <ConflictBadge workflow={workflow} />
      </th>
      <td data-state={state}>{t(STATES[state], { version: workflow.latestVersion })}</td>
      <td>
        {workflow.lastRun === null ? (
          t('workflow.list.neverRan')
        ) : (
          <Button variant="outline" onClick={() => props.onOpenRun(workflow.lastRun?.id ?? '')}>
            {t(keyOf(RUN_STATUS_KEYS, workflow.lastRun.status, 'workflow.runStatus.unknown'))}
          </Button>
        )}
      </td>
      <td className="flex flex-wrap gap-1">
        <RowActions {...props} state={state} />
      </td>
    </tr>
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

function RowActions(
  props: WorkflowRowProps & { readonly state: WorkflowState },
): React.JSX.Element {
  const { t } = useTranslation();
  const { workflow, state } = props;
  return (
    <>
      {props.onEdit !== undefined && (
        <Button variant="outline" onClick={props.onEdit}>
          {t('workflow.list.edit')}
        </Button>
      )}
      {(state === 'inactive' || state === 'pending') && (
        <Button onClick={props.onActivate}>{t('workflow.list.activate')}</Button>
      )}
      {state === 'invalid' && (
        <Button variant="outline" onClick={props.onActivate}>
          {t('workflow.list.why')}
        </Button>
      )}
      {workflow.activeVersion !== null && (
        <>
          <Button variant="outline" onClick={props.onRun}>
            {t('workflow.list.run')}
          </Button>
          <Button variant="outline" onClick={props.onDeactivate}>
            {t('workflow.list.deactivate')}
          </Button>
        </>
      )}
      <Button variant="outline" onClick={props.onExport}>
        {t('workflow.list.export')}
      </Button>
      <Button variant="outline" onClick={props.onExportTo}>
        {t('workflow.list.exportTo')}
      </Button>
    </>
  );
}

interface DialogsProps {
  readonly dialog: Dialog | null;
  readonly workflows: readonly WorkflowSummary[];
  onClose(): void;
  onOpenRun(runId: string): void;
}

function Dialogs({
  dialog,
  workflows,
  onClose,
  onOpenRun,
}: DialogsProps): React.JSX.Element | null {
  switch (dialog?.kind) {
    case 'activate':
      return <ActivationDialog workflowId={dialog.id} onClose={onClose} />;
    case 'import':
      return <ImportDialog workflows={workflows} initial={dialog.initial} onClose={onClose} />;
    case 'exportTo':
      return (
        <ExportToDialog
          workflowId={dialog.workflow.id}
          name={dialog.workflow.name}
          onClose={onClose}
        />
      );
    case 'run':
      return <RunDialog workflow={dialog.workflow} onClose={onClose} onOpenRun={onOpenRun} />;
    case 'pause':
      return <PauseDialog onClose={onClose} />;
    default:
      return null;
  }
}

/** The form of a run, once the outline of the active version is read. */
function RunDialog({
  workflow,
  onClose,
  onOpenRun,
}: {
  readonly workflow: WorkflowSummary;
  onClose(): void;
  onOpenRun(runId: string): void;
}): React.JSX.Element | null {
  const detail = useWorkflowDetail(workflow.id);
  // What a run asks for is what the active version asks — never a newer one waiting for review.
  const active = useWorkflowVersion(workflow.id, detail.data?.active?.version ?? null);
  if (active.data === undefined) {
    return null;
  }
  return (
    <ManualRunDialog
      workflowId={workflow.id}
      name={workflow.name}
      inputs={active.data.check.outline?.inputs ?? []}
      onClose={onClose}
      onStarted={(runId) => {
        onClose();
        onOpenRun(runId);
      }}
    />
  );
}

/** The global switch, asked first: how many runs it pauses at their safe point (S-193). */
function PauseDialog({ onClose }: { onClose(): void }): React.JSX.Element {
  const { t } = useTranslation();
  const { pause } = useWorkflows();
  const running = useActiveRuns().length;
  return (
    <DialogFrame
      open
      onClose={onClose}
      title={t('workflow.switch.title')}
      description={t('workflow.switch.description', { count: running })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            {t('workflow.switch.cancel')}
          </Button>
          <Button
            variant="destructive"
            disabled={pause.isPending}
            onClick={() => pause.mutate(true, { onSuccess: onClose })}
          >
            {t('workflow.switch.confirm')}
          </Button>
        </>
      }
    />
  );
}
