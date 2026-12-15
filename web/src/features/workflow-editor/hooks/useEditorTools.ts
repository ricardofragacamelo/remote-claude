import { useCallback, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowIssueFix } from '@remote-claude/contracts';

import { starterFields } from '../lib/starter';
import { freshName, referencesTo } from '../lib/workflow-document';
import type { DocumentOperation, Refusal } from '../lib/workflow-document';
import type { WorkflowDocument } from './useWorkflowDocument';

/** The words of each refusal — named in full for the check of the catalogues (S-52, S-79). */
const REFUSALS: Readonly<Record<Refusal, string>> = {
  unreadable: 'workflowEditor.refusal.unreadable',
  notFound: 'workflowEditor.refusal.notFound',
  nameTaken: 'workflowEditor.refusal.nameTaken',
  nameEmpty: 'workflowEditor.refusal.nameEmpty',
  nameReserved: 'workflowEditor.refusal.nameReserved',
  nameInvalid: 'workflowEditor.refusal.nameInvalid',
  afterOtherwise: 'workflowEditor.refusal.afterOtherwise',
  needsMaxVisits: 'workflowEditor.refusal.needsMaxVisits',
};

/** A removal waiting for its confirmation: the step, and the steps that point at it (S-53). */
export interface PendingRemoval {
  readonly step: string;
  readonly references: readonly string[];
}

/** The gestures of the editor, as edits of the text. */
export interface EditorTools {
  /** Why the last gesture changed nothing — translated; `null` when it did. */
  readonly refusal: string | null;
  /** A link to itself is waiting for the visits of the step (S-79). */
  readonly askVisits: string | null;
  readonly removal: PendingRemoval | null;
  /** Adds a step of [action] after [after], born from [starter] — the action's body (plan 39, D-07). */
  add(action: string, after: string | null, starter?: string): string | null;
  /** The certain correction of one problem, as one edit (plan 39, D-18). */
  fix(fix: WorkflowIssueFix): void;
  /** Every certain correction at once: one edit, one undo (S-74). */
  fixAll(fixes: readonly WorkflowIssueFix[]): void;
  link(from: string, to: string): void;
  unlink(from: string, to: string): void;
  condition(step: string, branch: number, when: Readonly<Record<string, unknown>>): void;
  loopWith(step: string, visits: number): void;
  move(node: string, x: number, y: number): void;
  rearrange(): void;
  rename(from: string, to: string): boolean;
  field(step: string, field: string, value: unknown): void;
  /** Asks to remove a step: at once when nothing points at it, else after the confirmation. */
  remove(step: string): void;
  confirmRemoval(): void;
  cancelRemoval(): void;
}

/**
 * The gestures of the canvas, the palette and the form as operations on the text (plan 36, B-11,
 * B-15…B-17): each one edit, or a refusal said in words with the text untouched.
 */
export function useEditorTools(document: WorkflowDocument): EditorTools {
  const { t } = useTranslation();
  const [refusal, setRefusal] = useState<string | null>(null);
  const [askVisits, setAskVisits] = useState<string | null>(null);
  const [removal, setRemoval] = useState<PendingRemoval | null>(null);

  const run = useCallback(
    (operation: DocumentOperation): boolean => {
      const result = document.apply(operation);
      if (result.kind === 'refused') {
        setRefusal(t(REFUSALS[result.reason]));
        if (result.reason === 'needsMaxVisits' && operation.kind === 'link') {
          setAskVisits(operation.from);
        }
        return false;
      }
      setRefusal(null);
      return true;
    },
    [document, t],
  );

  return {
    refusal,
    askVisits,
    removal,
    add: (action, after, starter = '') => {
      const name = freshName(document.text, action);
      const fields = starterFields(document.text, starter);
      return run({ kind: 'addStep', name, action, after, fields }) ? name : null;
    },
    fix: (fix) => {
      run({ kind: 'fix', fix });
    },
    fixAll: (fixes) => {
      run({ kind: 'fixAll', fixes });
    },
    link: (from, to) => {
      run({ kind: 'link', from, to });
    },
    unlink: (from, to) => {
      run({ kind: 'unlink', from, to });
    },
    condition: (step, branch, when) => {
      run({ kind: 'setCondition', step, branch, when });
    },
    loopWith: (step, visits) => {
      if (run({ kind: 'setField', step, field: 'maxVisits', value: visits })) {
        setAskVisits(null);
        run({ kind: 'link', from: step, to: step });
      }
    },
    move: (node, x, y) => {
      run({ kind: 'position', node, x, y });
    },
    rearrange: () => {
      run({ kind: 'clearLayout' });
    },
    rename: (from, to) => run({ kind: 'rename', from, to }),
    field: (step, field, value) => {
      run({ kind: 'setField', step, field, value });
    },
    remove: (step) => {
      const references = referencesTo(document.text, step);
      if (references.length === 0) {
        run({ kind: 'removeStep', name: step });
      } else {
        setRemoval({ step, references });
      }
    },
    confirmRemoval: () => {
      if (removal !== null) {
        run({ kind: 'removeStep', name: removal.step });
      }
      setRemoval(null);
    },
    cancelRemoval: () => {
      setRemoval(null);
    },
  };
}
