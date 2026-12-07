import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { UseMutationResult } from '@tanstack/react-query';
import type {
  WorkflowExportedPayload,
  WorkflowImportPreviewPayload,
  WorkflowImportResultPayload,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { workflowKeys } from '../lib/workflow-keys';
import {
  exportWorkflow,
  exportWorkflows,
  exportWorkflowTo,
  importWorkflows,
  previewImport,
} from '../services/workflow.service';
import type { ImportSource, ImportTargets } from '../services/workflow.service';

/** What the import of the screen does: a preview that saves nothing, then the import (S-191). */
export interface WorkflowImport {
  readonly preview: UseMutationResult<WorkflowImportPreviewPayload, AppError, ImportSource>;
  readonly save: UseMutationResult<
    WorkflowImportResultPayload,
    AppError,
    { source: ImportSource; targets: ImportTargets }
  >;
}

export function useWorkflowImport(): WorkflowImport {
  const client = useQueryClient();
  return {
    preview: useMutation({ mutationFn: previewImport }),
    save: useMutation({
      mutationFn: ({ source, targets }) => importWorkflows(source, targets),
      onSuccess: () => {
        void client.invalidateQueries({ queryKey: workflowKeys.list() });
      },
    }),
  };
}

/** What the exports of the screen do: download one or many, or write one into a folder (B-32). */
export interface WorkflowExport {
  readonly one: UseMutationResult<{ blob: Blob; fileName: string }, AppError, string>;
  readonly many: UseMutationResult<Blob, AppError, readonly string[]>;
  readonly to: UseMutationResult<
    WorkflowExportedPayload,
    AppError,
    { id: string; workspace: string; path: string; ifMatch: string | null }
  >;
}

export function useWorkflowExport(): WorkflowExport {
  return {
    one: useMutation({ mutationFn: exportWorkflow }),
    many: useMutation({ mutationFn: exportWorkflows }),
    to: useMutation({ mutationFn: ({ id, ...target }) => exportWorkflowTo(id, target) }),
  };
}
