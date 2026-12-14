import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';

import { useEngines } from '@/features/session';
import { readVisitor, writeVisitor } from '@/shared/lib/visitor-storage';
import { fetchBuilderModels } from '../services/workflow-builder.service';

/** Where the folder of each workflow's assistant is remembered (D-13). */
const folderKey = (workflowId: string) => `workflowBuilder.folder.${workflowId}`;

const asText = (value: unknown): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** What the panel asks before a conversation: the folder, remembered per workflow, and the model. */
export interface BuilderSetup {
  readonly folder: string | undefined;
  setFolder(folder: string | undefined): void;
  readonly model: string | null;
  setModel(model: string | null): void;
  /** The models of the default engine for the folder; empty until known, or when it lists none. */
  readonly models: readonly { readonly value: string; readonly displayName: string }[];
}

/** The choices of the panel before a conversation (plan 38, B-13; D-13, S-65). */
export function useBuilderSetup(workflowId: string): BuilderSetup {
  const [folder, setFolderState] = useState<string | undefined>(() =>
    readVisitor(folderKey(workflowId), asText),
  );
  const [model, setModel] = useState<string | null>(null);
  const engine = useEngines().directory?.defaultEngine ?? null;
  const models = useQuery({
    queryKey: ['workflowBuilder', 'models', engine, folder],
    queryFn: () => fetchBuilderModels(String(engine), String(folder)),
    enabled: engine !== null && folder !== undefined,
    staleTime: 60_000,
  });
  return {
    folder,
    setFolder: (next) => {
      setFolderState(next);
      setModel(null);
      if (next !== undefined) {
        writeVisitor(folderKey(workflowId), next);
      }
    },
    model,
    setModel,
    models: models.data ?? [],
  };
}
