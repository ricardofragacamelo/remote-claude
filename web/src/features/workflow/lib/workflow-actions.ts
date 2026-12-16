import {
  CircleCheck,
  CircleHelp,
  Download,
  FolderDown,
  Pencil,
  Play,
  PowerOff,
  Trash2,
} from 'lucide-react';
import type { WorkflowSummary } from '@remote-claude/contracts';

import type { SelectionBarAction } from '@/shared/components/SelectionActionBar';
import { stateOf } from './workflow-state';
import type { WorkflowState } from './workflow-state';

/** What the screen does for each action of a row. */
export interface WorkflowRowHandlers {
  /** Opens the editor — absent where there is none to open. */
  onEdit?(workflow: WorkflowSummary): void;
  /** The review of the version to turn on — or, of an invalid one, its errors. */
  onReview(workflow: WorkflowSummary): void;
  onRun(workflow: WorkflowSummary): void;
  onDeactivate(workflow: WorkflowSummary): void;
  onExport(workflow: WorkflowSummary): void;
  onExportTo(workflow: WorkflowSummary): void;
  onDelete(workflow: WorkflowSummary): void;
}

/** The action a state asks for — the one button a row shows (plan 32, D-85). */
const PRIMARY: Readonly<Record<WorkflowState, string>> = {
  active: 'workflow.run',
  pending: 'workflow.activate',
  inactive: 'workflow.activate',
  invalid: 'workflow.why',
};

/**
 * Everything a row does (plan 32, D-85, S-268): the same list for its `⋯` and for its context menu,
 * with only what its state allows — running and turning off ask for an active version.
 */
export function workflowRowActions(
  workflow: WorkflowSummary,
  handlers: WorkflowRowHandlers,
): readonly SelectionBarAction[] {
  const state = stateOf(workflow);
  const active = workflow.activeVersion !== null;
  const { onEdit } = handlers;
  const action = (
    id: string,
    labelKey: string,
    icon: SelectionBarAction['icon'],
    run: (workflow: WorkflowSummary) => void,
  ): SelectionBarAction => ({
    id,
    labelKey,
    icon,
    available: () => true,
    run: () => {
      run(workflow);
    },
  });

  return [
    ...(onEdit === undefined
      ? []
      : [action('workflow.edit', 'workflow.list.edit', Pencil, (each) => onEdit(each))]),
    ...(active
      ? [action('workflow.run', 'workflow.list.run', Play, (each) => handlers.onRun(each))]
      : []),
    ...(state === 'inactive' || state === 'pending'
      ? [
          action('workflow.activate', 'workflow.list.activate', CircleCheck, (each) =>
            handlers.onReview(each),
          ),
        ]
      : []),
    ...(state === 'invalid'
      ? [action('workflow.why', 'workflow.list.why', CircleHelp, (each) => handlers.onReview(each))]
      : []),
    ...(active
      ? [
          action('workflow.deactivate', 'workflow.list.deactivate', PowerOff, (each) =>
            handlers.onDeactivate(each),
          ),
        ]
      : []),
    action('workflow.export', 'workflow.list.export', Download, (each) => handlers.onExport(each)),
    action('workflow.exportTo', 'workflow.list.exportTo', FolderDown, (each) =>
      handlers.onExportTo(each),
    ),
    action('workflow.delete', 'workflow.list.delete', Trash2, (each) => handlers.onDelete(each)),
  ];
}

/** The action of [actions] the state of [workflow] asks for — the one button of its row. */
export function primaryActionOf(
  workflow: WorkflowSummary,
  actions: readonly SelectionBarAction[],
): SelectionBarAction | undefined {
  return actions.find((each) => each.id === PRIMARY[stateOf(workflow)]);
}
