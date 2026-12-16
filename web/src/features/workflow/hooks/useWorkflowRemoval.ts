import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import type { AppError } from '@/shared/api/errors';
import { useBatchRemoveFlow } from '@/shared/hooks/useBatchRemoveFlow';
import type { BatchRemoveFlow } from '@/shared/hooks/useBatchRemoveFlow';
import { settledBatch } from '@/shared/lib/settled-batch';
import type { BatchItemResult, BatchTarget } from '@/shared/lib/settled-batch';
import { logger } from '@/shared/logging/logger';
import { workflowKeys } from '../lib/workflow-keys';
import { deleteWorkflow } from '../services/workflow.service';

export interface WorkflowRemoval extends BatchRemoveFlow<BatchTarget> {
  /** What the last confirm could not delete, each with why. */
  readonly refused: readonly BatchItemResult[];
}

/**
 * Deleting one workflow or a selection (plan 32, D-85, S-271…S-273): asked once, one request per
 * workflow, one refused never stopping the others. The list is read again whatever came back — one
 * already deleted elsewhere is refused here and leaves the list all the same.
 */
export function useWorkflowRemoval(): WorkflowRemoval {
  const client = useQueryClient();
  const [refused, setRefused] = useState<readonly BatchItemResult[]>([]);
  const flow = useBatchRemoveFlow<BatchTarget>(async (targets) => {
    const results = await settledBatch(
      targets,
      (target) => deleteWorkflow(target.id),
      // The client refuses with nothing else.
      (reason) => reason as AppError,
    );
    const failed = results.filter((result) => !result.ok);
    setRefused(failed);
    logger.debug(
      { op: 'workflow.delete', count: results.length, refused: failed.length },
      'workflows changed',
    );
    void client.invalidateQueries({ queryKey: workflowKeys.all });
    return results;
  });

  return {
    ...flow,
    refused,
    ask: (targets) => {
      setRefused([]);
      flow.ask(targets);
    },
  };
}
