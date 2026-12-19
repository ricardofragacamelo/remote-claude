import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowDetailPayload } from '@remote-claude/contracts';

/** "Run" from the editor (plan 42, B-15, D-11): why it is off, its form, and the mode Run. */
export interface EditorRun {
  /** Why "Run" is off — translated —, `null` when it is on (S-93). */
  readonly blocked: string | null;
  /** The form of the inputs is open. */
  readonly asking: boolean;
  /** The run the editor follows in the mode Run — `null` out of it. */
  readonly runId: string | null;
  ask(): void;
  dismiss(): void;
  started(runId: string): void;
  /** "Back to editing": out of the mode, the run going on (S-96). */
  leave(): void;
}

/**
 * Whether [workflow] can run what the editor shows: the version on is the one on screen, saved — the
 * reason in words otherwise, "Save and activate" first (D-11).
 */
function blockedOf(
  workflow: WorkflowDetailPayload,
  dirty: boolean,
  base: number,
  t: (key: string) => string,
): string | null {
  if (workflow.active === null) {
    return t('workflowEditor.run.notActive');
  }
  if (dirty) {
    return t('workflowEditor.run.unsaved');
  }
  return workflow.active.version === base ? null : t('workflowEditor.run.notActiveVersion');
}

export function useEditorRun(
  workflow: WorkflowDetailPayload,
  dirty: boolean,
  base: number,
): EditorRun {
  const { t } = useTranslation();
  const [asking, setAsking] = useState(false);
  const [runId, setRunId] = useState<string | null>(null);
  return {
    blocked: blockedOf(workflow, dirty, base, t),
    asking,
    runId,
    ask: () => {
      setAsking(true);
    },
    dismiss: () => {
      setAsking(false);
    },
    started: (id) => {
      setAsking(false);
      setRunId(id);
    },
    leave: () => {
      setRunId(null);
    },
  };
}
