import type { HistoryWords } from './edit-history';
import type { DocumentOperation } from './workflow-document';

/** The key of each operation in the history — named in full for the check of the catalogues. */
const HISTORY_KEYS: Readonly<Record<DocumentOperation['kind'], string>> = {
  addStep: 'workflowEditor.history.addStep',
  removeStep: 'workflowEditor.history.removeStep',
  rename: 'workflowEditor.history.rename',
  setField: 'workflowEditor.history.setField',
  link: 'workflowEditor.history.link',
  unlink: 'workflowEditor.history.unlink',
  setCondition: 'workflowEditor.history.setCondition',
  position: 'workflowEditor.history.position',
  positions: 'workflowEditor.history.positions',
  clearLayout: 'workflowEditor.history.clearLayout',
  fix: 'workflowEditor.history.fix',
  fixAll: 'workflowEditor.history.fixAll',
  moveInto: 'workflowEditor.history.moveInto',
  insertBetween: 'workflowEditor.history.insertBetween',
  duplicate: 'workflowEditor.history.duplicate',
  removeSteps: 'workflowEditor.history.removeSteps',
  wrap: 'workflowEditor.history.wrap',
  paste: 'workflowEditor.history.paste',
  addNote: 'workflowEditor.history.addNote',
  editNote: 'workflowEditor.history.editNote',
  moveNote: 'workflowEditor.history.moveNote',
  removeNote: 'workflowEditor.history.removeNote',
  setLayout: 'workflowEditor.history.setLayout',
  setTopField: 'workflowEditor.history.setTopField',
};

/** The words of an operation in the history: its key and its params. */
function words(
  kind: DocumentOperation['kind'],
  params?: Readonly<Record<string, string | number>>,
): HistoryWords {
  return params === undefined ? { key: HISTORY_KEYS[kind] } : { key: HISTORY_KEYS[kind], params };
}

/** The words of the operations that name one step. */
const ONE_STEP: Readonly<Partial<Record<DocumentOperation['kind'], (op: never) => string>>> = {
  addStep: (op: { name: string }) => op.name,
  removeStep: (op: { name: string }) => op.name,
  insertBetween: (op: { name: string }) => op.name,
  duplicate: (op: { name: string }) => op.name,
  position: (op: { node: string }) => op.node,
  setCondition: (op: { step: string }) => op.step,
  moveInto: (op: { name: string }) => op.name,
};

/** The words of the operations with more to say than one step. */
const SAID: Readonly<
  Partial<
    Record<DocumentOperation['kind'], (op: never) => Readonly<Record<string, string | number>>>
  >
> = {
  rename: (op: { from: string; to: string }) => ({ from: op.from, to: op.to }),
  setField: (op: { step: string; field: string }) => ({ step: op.step, field: op.field }),
  link: (op: { from: string; to: string }) => ({ from: op.from, to: op.to }),
  unlink: (op: { from: string; to: string }) => ({ from: op.from, to: op.to }),
  removeSteps: (op: { names: readonly string[] }) => ({ steps: op.names.join(', ') }),
  wrap: (op: { group: string }) => ({ group: op.group }),
  fixAll: (op: { fixes: readonly unknown[] }) => ({ count: op.fixes.length }),
  positions: (op: { moves: readonly unknown[] }) => ({ count: op.moves.length }),
  setTopField: (op: { field: string }) => ({ field: op.field }),
};

/** What an operation of the document is called in the history of edits (plan 40, B-17). */
export function historyWords(op: DocumentOperation): HistoryWords {
  const step = ONE_STEP[op.kind];
  if (step !== undefined) {
    return words(op.kind, { step: step(op as never) });
  }
  const said = SAID[op.kind];
  return said === undefined ? words(op.kind) : words(op.kind, said(op as never));
}
