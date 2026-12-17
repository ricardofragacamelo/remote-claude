import { useState } from 'react';

import { useCreateWorkflow } from '@/features/workflow';
import { logger } from '@/shared/logging/logger';
import { bindBuilderConversation } from '../services/workflow-builder.service';
import type { BuilderControl } from './useBuilderConversation';

/** Hands [conversation] to [workflowId] — its id once it went, `null` when it could not. */
async function handOver(conversation: string, workflowId: string): Promise<string | null> {
  try {
    await bindBuilderConversation(conversation, workflowId);
    return conversation;
  } catch (error) {
    logger.warn(
      { op: 'workflowBuilder.bind', conversation, err: String(error) },
      'the conversation did not go to the workflow made',
    );
    return null;
  }
}

/**
 * "Create workflow" (plan 41, D-06): the text goes through the same way as any other, then the
 * conversation goes to the workflow made. One that cannot go does not lose the workflow. `making` stays
 * on once it is made — the screen is on its way out, and a second click makes nothing (S-71).
 */
export function useMakeWorkflow(
  builder: BuilderControl,
  onCreated: (workflowId: string, conversation: string | null) => void,
) {
  const create = useCreateWorkflow();
  const [making, setMaking] = useState(false);
  const make = async (conversation: string, yaml: string): Promise<void> => {
    setMaking(true);
    try {
      const { id } = await create.mutateAsync(yaml);
      const bound = await handOver(conversation, id);
      if (bound !== null) {
        builder.release();
      }
      onCreated(id, bound);
    } catch {
      // The refusal is the mutation's, and the dialog says it; the proposal stays (S-70).
      setMaking(false);
    }
  };
  return { make, making, error: create.error };
}
