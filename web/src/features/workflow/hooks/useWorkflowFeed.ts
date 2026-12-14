import { useQueryClient } from '@tanstack/react-query';
import type { QueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';

import { sharedHolder } from '@/shared/lib/shared-holder';
import { workflowKeys } from '../lib/workflow-keys';
import { watchWorkflows } from '../services/workflow-watch.service';
import { applyItem, applyRemediation, applyRun, applyStep, reloadAll } from './workflow-cache';

/** The one watch of the runs, shared by every screen that wants them live. */
const retain = sharedHolder((client: QueryClient) =>
  watchWorkflows({
    onRun: (run) => {
      applyRun(client, run);
    },
    onStep: (runId, step) => {
      applyStep(client, runId, step);
    },
    onRemediation: (runId, remediation) => {
      applyRemediation(client, runId, remediation);
    },
    onItem: (runId, item) => {
      applyItem(client, runId, item);
    },
    onDefinition: (workflowId) => {
      void client.invalidateQueries({ queryKey: workflowKeys.list() });
      if (workflowId !== null) {
        // An editor open on it hears of a version saved elsewhere at once (plan 36, S-89).
        void client.invalidateQueries({ queryKey: workflowKeys.detail(workflowId) });
      }
    },
    onImported: () => {
      void client.invalidateQueries({ queryKey: workflowKeys.runs() });
    },
    onStale: () => {
      reloadAll(client);
    },
  }),
);

/**
 * Keeps the runs live while the caller is up — the screens, the status bar — with **one** watch
 * however many hold it (B-35).
 */
export function useWorkflowFeed(): void {
  const client = useQueryClient();

  useEffect(() => retain(client), [client]);
}
