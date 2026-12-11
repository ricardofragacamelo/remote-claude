import { useCallback, useRef } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type {
  WorkflowDetailPayload,
  WorkflowRunStartedPayload,
  WorkflowTemplateListPayload,
} from '@remote-claude/contracts';

import type { AppError } from '@/shared/api/errors';
import { workflowKeys } from '../lib/workflow-keys';
import {
  customizeTemplate,
  fetchTemplates,
  startTemplate,
} from '../services/workflow-template.service';
import type { TemplateFields } from '../types/workflow';

/** The models of the product (plan 34, B-30). */
export function useTemplates() {
  return useQuery<WorkflowTemplateListPayload, AppError>({
    queryKey: workflowKeys.templates(),
    queryFn: fetchTemplates,
  });
}

/** A new key for one request to run a model. */
function newKey(): string {
  return globalThis.crypto.randomUUID();
}

/**
 * A run of a model (S-179): the same form sent again — a second click, a retry after a failure —
 * carries the same `Idempotency-Key`, so it answers the same run; a form changed since takes a new
 * one. The lists are read again once the run was admitted.
 */
export function useStartTemplate(templateId: string) {
  const client = useQueryClient();
  const last = useRef<{ readonly body: string; readonly key: string } | null>(null);
  const keyFor = useCallback((fields: TemplateFields): string => {
    const body = JSON.stringify(fields);
    if (last.current?.body !== body) {
      last.current = { body, key: newKey() };
    }
    return last.current.key;
  }, []);
  return useMutation<WorkflowRunStartedPayload, AppError, TemplateFields>({
    mutationFn: (fields) => startTemplate(templateId, fields, keyFor(fields)),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: workflowKeys.runs() });
    },
  });
}

/** The model as a workflow of the person's, in their words (B-29) — the list read again after. */
export function useCustomizeTemplate(templateId: string) {
  const client = useQueryClient();
  return useMutation<
    WorkflowDetailPayload,
    AppError,
    Omit<TemplateFields, 'inputs'> & { readonly texts: Readonly<Record<string, string>> }
  >({
    mutationFn: (fields) => customizeTemplate(templateId, fields),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: workflowKeys.list() });
    },
  });
}
