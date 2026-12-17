import { useState } from 'react';

import { readVisitor, writeVisitor } from '@/shared/lib/visitor-storage';
import { NO_AGENT } from '../lib/workflow-agent';
import type { WorkflowAgent } from '../lib/workflow-agent';

/** Where the folder of each workflow's assistant is remembered (D-13). */
const folderKey = (workflowId: string) => `workflowBuilder.folder.${workflowId}`;

const asText = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/**
 * What the panel asks before a conversation: the folder, remembered per workflow, and the agent —
 * its engine, its model and its effort, each `null` for that agent's configured default.
 */
export interface BuilderSetup {
  readonly folder: string | undefined;
  setFolder(folder: string | undefined): void;
  readonly agent: WorkflowAgent;
  setAgent(agent: WorkflowAgent): void;
}

/** The choices of the panel before a conversation (plan 38, B-13; D-13, S-65). */
export function useBuilderSetup(workflowId: string): BuilderSetup {
  const [folder, setFolderState] = useState<string | undefined>(() =>
    readVisitor(folderKey(workflowId), asText),
  );
  const [agent, setAgent] = useState<WorkflowAgent>(NO_AGENT);
  return {
    folder,
    setFolder: (next) => {
      setFolderState(next);
      // The models and their defaults are the folder's: the agent stays, its model and effort go.
      setAgent((before) => ({ ...NO_AGENT, engine: before.engine }));
      if (next !== undefined) {
        writeVisitor(folderKey(workflowId), next);
      }
    },
    agent,
    setAgent,
  };
}
