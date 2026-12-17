import { useState } from 'react';
import type { ReactNode } from 'react';
import { Download, Trash2, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowSummary } from '@remote-claude/contracts';

import { Button } from '@/shared/components/ui/button';
import { DialogFrame } from '@/shared/components/DialogFrame';
import { EmptyState } from '@/shared/components/EmptyState';
import { ErrorState } from '@/shared/components/ErrorState';
import { LoadStatus } from '@/shared/components/LoadStatus';
import { RemoveConfirmDialog } from '@/shared/components/RemoveConfirmDialog';
import type { RemoveConfirmKeys } from '@/shared/components/RemoveConfirmDialog';
import { SelectionActionBar } from '@/shared/components/SelectionActionBar';
import type { SelectionBarKeys } from '@/shared/components/SelectionActionBar';
import { useSelection } from '@/shared/hooks/useSelection';
import type { BatchItemResult } from '@/shared/lib/settled-batch';
import { useWorkflowRemoval } from '../hooks/useWorkflowRemoval';
import { useActiveRuns } from '../hooks/useWorkflowRuns';
import { useWorkflowDetail, useWorkflows, useWorkflowVersion } from '../hooks/useWorkflows';
import { useWorkflowExport } from '../hooks/useWorkflowImport';
import type { WorkflowRowHandlers } from '../lib/workflow-actions';
import { ActivationDialog } from './ActivationDialog';
import type { ActivationDialogProps } from './ActivationDialog';
import { ErrorLine } from './ErrorLine';
import { ExportToDialog } from './ExportToDialog';
import { ImportDialog } from './ImportDialog';
import { ManualRunDialog } from './ManualRunDialog';
import { NewWorkflowDialog } from './NewWorkflowDialog';
import { WorkflowsTable } from './WorkflowsTable';
import { WorkflowsToolbar } from './WorkflowsToolbar';

/** What the assistant does from the list (plan 41, F3) — drawn by the app, which knows the editor. */
export interface WorkflowAssistant {
  /** "Describe what I want": the dialog that writes a new workflow (D-06). */
  describe(props: { onClose(): void }): ReactNode;
  /** The review inside the review of an activation (D-16). */
  readonly review: NonNullable<ActivationDialogProps['review']>;
}

export interface WorkflowsScreenProps {
  /** Saves a download — where the app asks where, or by a link to its blob. */
  onSave(blob: Blob, fileName: string): void;
  onOpenRun(runId: string): void;
  /** Opens the editor of a workflow (plan 36, B-08) — absent where there is none to open. */
  onEdit?(workflowId: string): void;
  /** Opens the models of the product (plan 34, D-99) — absent where there is no screen of them. */
  onTemplates?(): void;
  /** Opens every run of every workflow — absent where there is no screen of them. */
  onOpenRuns?(): void;
  /** A workflow just created from a model, marked in the list (plan 34, B-30). */
  readonly highlight?: string;
  /** The workflow assistant — absent where there is none to call. */
  readonly assistant?: WorkflowAssistant;
}

const SELECTION_KEYS: SelectionBarKeys = {
  ariaLabel: 'workflow.selection.label',
  count: 'workflow.selection.count',
};

const DELETE_KEYS: RemoveConfirmKeys = {
  titleOne: 'workflow.delete.titleOne',
  titleMany: 'workflow.delete.titleMany',
  description: 'workflow.delete.description',
  keep: 'workflow.delete.keep',
  confirm: 'workflow.delete.confirm',
  pending: 'workflow.delete.pending',
  list: 'workflow.delete.list',
};

type Dialog =
  | { readonly kind: 'activate'; readonly id: string }
  | { readonly kind: 'run'; readonly workflow: WorkflowSummary }
  | { readonly kind: 'exportTo'; readonly workflow: WorkflowSummary }
  | { readonly kind: 'import'; readonly initial: 'paste' | 'upload' | 'folder' }
  | { readonly kind: 'pause' }
  | { readonly kind: 'new' }
  | { readonly kind: 'describe' };

/**
 * The workflows of the user (plan 32, B-36, D-85): each with its state — active, inactive, invalid, or
 * a new version waiting for review — and its last run. A row shows the one button its state asks for
 * and keeps the rest in its menu; "New workflow" offers the ways one starts to exist; a
 * selection brings the bar of what is done to many; and the global switch asks first and says how many
 * runs it pauses (S-188, S-193).
 */
export function WorkflowsScreen({
  onSave,
  onOpenRun,
  onEdit,
  onTemplates,
  onOpenRuns,
  highlight,
  assistant,
}: WorkflowsScreenProps): React.JSX.Element {
  const { t } = useTranslation();
  const workflows = useWorkflows();
  const exports = useWorkflowExport();
  const removal = useWorkflowRemoval();
  const selection = useSelection();
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const close = (): void => setDialog(null);

  // Without a list there is nothing to keep: what failed, and "try again". With one, a later read that
  // fails — the backend restarting — is said above it, and the list stays (S-277).
  if (workflows.list === undefined) {
    return (
      <LoadStatus
        isLoading={workflows.isLoading}
        error={workflows.error}
        loadingLabel={t('workflow.list.loading')}
        onRetry={workflows.retry}
        rows={3}
      />
    );
  }
  const { items, paused, held } = workflows.list;
  // Only what the list shows: one deleted elsewhere meanwhile is in no count and in no export.
  const selected = items.filter((item) => selection.ids.has(item.id));

  const handlers: WorkflowRowHandlers = {
    ...(onEdit === undefined ? {} : { onEdit: ({ id }: WorkflowSummary) => onEdit(id) }),
    onReview: ({ id }) => setDialog({ kind: 'activate', id }),
    onRun: (workflow) => setDialog({ kind: 'run', workflow }),
    onDeactivate: ({ id }) => workflows.deactivate.mutate(id),
    onExport: ({ id }) => {
      exports.one.mutate(id, { onSuccess: (file) => onSave(file.blob, file.fileName) });
    },
    onExportTo: (workflow) => setDialog({ kind: 'exportTo', workflow }),
    onDelete: (workflow) => removal.ask([workflow]),
  };

  return (
    <div className="flex flex-col gap-4">
      <WorkflowsToolbar
        paused={paused}
        held={held}
        // With an editor to open, "Blank" makes the workflow and opens it there (plan 36, D-50);
        // without one, it is still the import on its paste tab (D-33).
        onBlank={() =>
          setDialog(onEdit === undefined ? { kind: 'import', initial: 'paste' } : { kind: 'new' })
        }
        onDescribe={describing(assistant, setDialog)}
        onImport={() => setDialog({ kind: 'import', initial: 'upload' })}
        onPause={() => setDialog({ kind: 'pause' })}
        onResume={() => workflows.pause.mutate(false)}
        onTemplate={onTemplates}
        onOpenRuns={onOpenRuns}
      />
      <SelectedWorkflows
        count={selected.length}
        exporting={exports.many.isPending}
        onExport={() => {
          exports.many.mutate(
            selected.map((each) => each.id),
            { onSuccess: (blob) => onSave(blob, 'workflows.zip') },
          );
        }}
        onDelete={() => removal.ask(selected)}
        onClear={selection.clear}
      />
      {workflows.error !== null && <ErrorState error={workflows.error} onRetry={workflows.retry} />}
      <ErrorLine error={workflows.deactivate.error ?? exports.one.error ?? exports.many.error} />
      <RefusedDeletions refused={removal.refused} />
      {items.length === 0 ? (
        <EmptyState title={t('workflow.list.empty')} description={t('workflow.list.emptyHelp')} />
      ) : (
        <WorkflowsTable
          workflows={items}
          selection={selection}
          handlers={handlers}
          highlight={highlight}
          onOpenRun={onOpenRun}
        />
      )}
      {dialog?.kind === 'new' && onEdit !== undefined ? (
        <NewWorkflowDialog
          onCreated={onEdit}
          onPaste={() => setDialog({ kind: 'import', initial: 'paste' })}
          onClose={close}
        />
      ) : (
        <Dialogs
          dialog={dialog}
          workflows={items}
          assistant={assistant}
          onClose={close}
          onOpenRun={onOpenRun}
        />
      )}
      <RemoveConfirmDialog
        targets={removal.targets}
        pending={removal.pending}
        keys={DELETE_KEYS}
        onCancel={removal.cancel}
        onConfirm={removal.confirm}
      />
    </div>
  );
}

/** "Describe what I want", where there is an assistant to hear it (plan 41, B-12). */
function describing(
  assistant: WorkflowAssistant | undefined,
  open: (dialog: Dialog) => void,
): (() => void) | undefined {
  return assistant === undefined ? undefined : () => open({ kind: 'describe' });
}

/** What is done to the workflows selected — nothing on screen while none is (D-85, S-274). */
function SelectedWorkflows({
  count,
  exporting,
  onExport,
  onDelete,
  onClear,
}: {
  readonly count: number;
  readonly exporting: boolean;
  onExport(): void;
  onDelete(): void;
  onClear(): void;
}): React.JSX.Element {
  return (
    <SelectionActionBar
      count={count}
      keys={SELECTION_KEYS}
      actions={[
        {
          id: 'workflow.exportSelected',
          labelKey: 'workflow.selection.export',
          icon: Download,
          available: () => !exporting,
          run: onExport,
        },
        {
          id: 'workflow.deleteSelected',
          labelKey: 'workflow.selection.delete',
          icon: Trash2,
          available: () => true,
          run: onDelete,
        },
        {
          id: 'workflow.clearSelection',
          labelKey: 'workflow.selection.clear',
          icon: X,
          available: () => true,
          run: onClear,
        },
      ]}
    />
  );
}

/** The workflows the last confirm could not delete, each with why (S-272). */
function RefusedDeletions({
  refused,
}: {
  readonly refused: readonly BatchItemResult[];
}): React.JSX.Element | null {
  const { t } = useTranslation();
  if (refused.length === 0) {
    return null;
  }
  return (
    <ul role="alert" className="text-ui-sm text-destructive">
      {refused.map(({ id, name, error }) => (
        <li key={id}>
          {t('workflow.delete.refused', {
            name,
            reason: error === undefined ? '' : t(error.messageKey, error.params),
          })}
        </li>
      ))}
    </ul>
  );
}

interface DialogsProps {
  readonly dialog: Dialog | null;
  readonly workflows: readonly WorkflowSummary[];
  readonly assistant: WorkflowAssistant | undefined;
  onClose(): void;
  onOpenRun(runId: string): void;
}

function Dialogs({
  dialog,
  workflows,
  assistant,
  onClose,
  onOpenRun,
}: DialogsProps): React.JSX.Element | null {
  switch (dialog?.kind) {
    case 'activate':
      return (
        <ActivationDialog
          workflowId={dialog.id}
          onClose={onClose}
          {...(assistant === undefined ? {} : { review: assistant.review })}
        />
      );
    case 'describe':
      return <>{assistant?.describe({ onClose })}</>;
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
