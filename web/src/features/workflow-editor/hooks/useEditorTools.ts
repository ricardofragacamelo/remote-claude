import { useCallback, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraphEdge, WorkflowIssueFix } from '@remote-claude/contracts';

import { starterFields } from '../lib/starter';
import { stepNameOf } from '../lib/step-names';
import { freshName, referencesTo } from '../lib/workflow-document';
import type { DocumentOperation, Refusal } from '../lib/workflow-document';
import type { LinkKind } from '../lib/document-gestures';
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
  notContiguous: 'workflowEditor.refusal.notContiguous',
  notSteps: 'workflowEditor.refusal.notSteps',
  tooManyNotes: 'workflowEditor.refusal.tooManyNotes',
};

/** A fresh id for a note of the canvas — no two notes share one (plan 40, D-01). */
function noteId(): string {
  return `note-${crypto.randomUUID().slice(0, 8)}`;
}

/** A removal waiting for its confirmation: the step, and the steps that point at it (S-53). */
export interface PendingRemoval {
  readonly step: string;
  readonly references: readonly string[];
}

/** The gestures of the editor, as edits of the text. */
export interface EditorTools {
  /** Why the last gesture changed nothing — translated; `null` when it did. */
  readonly refusal: string | null;
  /** The same, read at once after a gesture — what the canvas says of its own (plan 40, S-49). */
  lastRefusal(): string | null;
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
  /** A step of [action] put on [edge], in its branch (plan 40, B-07) — its name, or `null`. */
  insertOn(edge: WorkflowGraphEdge, action: string, starter?: string): string | null;
  /** A copy of [step] right after it (B-08) — the copy's name, or `null`. */
  duplicate(step: string): string | null;
  /** Several steps taken out as one edit (B-09). */
  removeMany(steps: readonly string[]): void;
  /** A run of steps wrapped in a group of [action] (B-09) — the group's name, or `null`. */
  wrap(steps: readonly string[], action: 'foreach' | 'repeat'): string | null;
  /** Steps copied, pasted after [after] (B-10) — whether they went in. */
  paste(fragment: string, after: string | null): boolean;
  /** Several nodes placed at once (B-09). */
  moveMany(moves: readonly { readonly id: string; readonly x: number; readonly y: number }[]): void;
  /** The notes of the canvas (B-12). */
  addNote(x: number, y: number): void;
  editNote(id: string, text: string): void;
  moveNote(id: string, x: number, y: number): void;
  removeNote(id: string): void;
  /** A field of the top of the text (plan 40, B-14) — `undefined` takes it out. */
  topField(field: string, value: unknown): void;
  /** The way the drawing flows (plan 40, B-16): down is the default, written as no key. */
  direct(direction: 'down' | 'right'): void;
}

/** The way out of a step an edge of the graph is, for an insertion on it (plan 40, D-07). */
function linkOf(edge: WorkflowGraphEdge): LinkKind {
  return edge.kind;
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
  const last = useRef<string | null>(null);

  const run = useCallback(
    (operation: DocumentOperation): boolean => {
      const result = document.apply(operation);
      if (result.kind === 'refused') {
        last.current = t(REFUSALS[result.reason]);
        setRefusal(last.current);
        if (result.reason === 'needsMaxVisits' && operation.kind === 'link') {
          setAskVisits(operation.from);
        }
        return false;
      }
      last.current = null;
      setRefusal(null);
      return true;
    },
    [document, t],
  );

  return {
    refusal,
    lastRefusal: () => last.current,
    askVisits,
    removal,
    add: (action, after, starter = '') => {
      const name = freshName(document.text, stepNameOf(t, action));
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
        run({ kind: 'removeSteps', names: [step] });
      } else {
        setRemoval({ step, references });
      }
    },
    confirmRemoval: () => {
      if (removal !== null) {
        run({ kind: 'removeSteps', names: [removal.step] });
      }
      setRemoval(null);
    },
    cancelRemoval: () => {
      setRemoval(null);
    },
    insertOn: (edge, action, starter = '') => {
      const name = freshName(document.text, stepNameOf(t, action));
      const fields = starterFields(document.text, starter);
      return run({
        kind: 'insertBetween',
        name,
        action,
        fields,
        from: edge.from,
        to: edge.to,
        link: linkOf(edge),
        branch: edge.branch,
      })
        ? name
        : null;
    },
    duplicate: (step) => {
      const as = freshName(document.text, step);
      return run({ kind: 'duplicate', name: step, as }) ? as : null;
    },
    removeMany: (steps) => {
      run({ kind: 'removeSteps', names: steps });
    },
    wrap: (steps, action) => {
      const group = freshName(document.text, stepNameOf(t, action));
      return run({ kind: 'wrap', names: steps, group, action }) ? group : null;
    },
    paste: (fragment, after) => run({ kind: 'paste', fragment, after }),
    moveMany: (moves) => {
      run({ kind: 'positions', moves: moves.map(({ id, x, y }) => ({ node: id, x, y })) });
    },
    addNote: (x, y) => {
      run({ kind: 'addNote', id: noteId(), x, y });
    },
    editNote: (id, text) => {
      run({ kind: 'editNote', id, text });
    },
    moveNote: (id, x, y) => {
      run({ kind: 'moveNote', id, x, y });
    },
    removeNote: (id) => {
      run({ kind: 'removeNote', id });
    },
    topField: (field, value) => {
      run({ kind: 'setTopField', field, value });
    },
    direct: (direction) => {
      run({
        kind: 'setLayout',
        key: '$direction',
        value: direction === 'right' ? 'right' : undefined,
      });
    },
  };
}
