import { useCallback, useMemo, useState } from 'react';
import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type {
  WorkflowAction,
  WorkflowGraph,
  WorkflowGraphEdge,
  WorkflowGraphNode,
} from '@remote-claude/contracts';

import { useCommands } from '@/features/commands';
import type { CommandDeclaration, Keybinding } from '@/features/commands';
import { KIND_LOOKS } from '@/features/workflow-flow';
import type { CanvasEditing, NodeMenuItem } from '@/features/workflow-flow';
import { logger } from '@/shared/logging/logger';
import { InsertMenu } from '../components/ActionPicker';
import { copySteps } from '../lib/document-gestures';
import { catalogText } from '../lib/catalog-text';
import type { EditorTools } from './useEditorTools';
import type { WorkflowDocument } from './useWorkflowDocument';

/** What the editing of the canvas works on. */
export interface CanvasEditingInput {
  readonly document: WorkflowDocument;
  readonly tools: EditorTools;
  readonly graph: WorkflowGraph;
  readonly actions: readonly WorkflowAction[];
  readonly selected: string | null;
  choose(id: string | null): void;
  /** "Show in the text" — the step's lines in the text mode. */
  showText(id: string): void;
  /** "Add after" — the palette's search, the step chosen. */
  focusPalette(): void;
  /** Items of other features at the end of the menu of a node (plan 41 adds "Ask the assistant"). */
  extraItems?(id: string): readonly NodeMenuItem[];
  /** What the canvas says of its own gestures: why one did nothing, or `null` once one did. */
  onNotice(message: string | null): void;
}

/** What the editor gets back: the editing for the canvas, and the steps chosen together. */
export interface CanvasEditingResult {
  readonly editing: CanvasEditing;
  readonly selection: ReadonlySet<string>;
  /** One step chosen alone — from the list, the text, a problem: the many chosen are let go. */
  choose(id: string | null): void;
  /** The list of actions of a "+" pressed — drawn by the editor over the drawing (B-07). */
  readonly insertMenu: ReactNode;
}

/** The steps of a graph that a gesture can take — never the trigger, the ends or a ghost. */
function stepIds(graph: WorkflowGraph): string[] {
  return graph.nodes.filter((node) => !node.id.startsWith('$')).map((node) => node.id);
}

/** The words a key is shown with in a menu, on this system. */
const SHORTCUTS = {
  remove: 'Del',
  duplicate: 'Ctrl+D',
  rename: 'F2',
} as const;

/**
 * The editing of plan 40 on the canvas (B-07…B-12): the steps chosen together, the name edited in
 * place, the search, the clipboard, the menu of a node and the "+" of a link — and their shortcuts,
 * live while the focus is in the canvas or the palette (`workflowEditor`, D-03).
 */
export function useCanvasEditing(input: CanvasEditingInput): CanvasEditingResult {
  const { t } = useTranslation();
  const { tools, graph, selected } = input;
  const [many, setMany] = useState<ReadonlySet<string> | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [inserting, setInserting] = useState<{
    readonly edge: WorkflowGraphEdge;
    readonly at: { readonly x: number; readonly y: number };
  } | null>(null);

  const selection = useMemo<ReadonlySet<string>>(
    () => many ?? new Set(selected === null ? [] : [selected]),
    [many, selected],
  );
  const chosen = useMemo(() => [...selection], [selection]);
  const ready = input.document.model !== null;

  const choose = useCallback(
    (id: string | null) => {
      setMany(null);
      input.choose(id);
    },
    [input],
  );

  // One step asks first when others point at it (plan 36, S-53); several go as one edit.
  const remove = (): void => {
    if (chosen.length === 1) {
      tools.remove(chosen[0] as string);
    } else {
      tools.removeMany(chosen);
      setMany(null);
    }
  };

  const copy = async (cut: boolean): Promise<void> => {
    const fragment = copySteps(input.document.text, chosen);
    if (fragment === null) {
      return;
    }
    try {
      await navigator.clipboard.writeText(fragment);
      logger.debug({ op: 'workflowEditor.clipboard', steps: chosen.length, cut }, 'steps copied');
      if (cut) {
        tools.removeMany(chosen);
        setMany(null);
      }
    } catch (error) {
      logger.warn({ op: 'workflowEditor.clipboard', err: error }, 'the clipboard refused a copy');
      input.onNotice(t('workflowEditor.clipboard.refused'));
    }
  };

  /** A gesture of the canvas done: said nothing when it went in, its refusal when it did not. */
  const said = <T,>(result: T): T => {
    input.onNotice(result === null || result === false ? tools.lastRefusal() : null);
    return result;
  };

  const paste = async (): Promise<void> => {
    try {
      const fragment = await navigator.clipboard.readText();
      logger.debug({ op: 'workflowEditor.clipboard', chars: fragment.length }, 'steps pasted');
      said(tools.paste(fragment, selected));
    } catch (error) {
      logger.warn({ op: 'workflowEditor.clipboard', err: error }, 'the clipboard refused a paste');
      input.onNotice(t('workflowEditor.clipboard.refused'));
    }
  };

  const duplicate = (id: string): void => {
    const copied = said(tools.duplicate(id));
    if (copied !== null) {
      choose(copied);
    }
  };

  const one = (): string | null => (chosen.length === 1 ? (chosen[0] as string) : null);

  useCommands(
    canvasCommands({
      ready,
      some: chosen.length > 0,
      one,
      remove,
      duplicate,
      rename: setRenaming,
      find: () => {
        setSearching(true);
      },
      copy: (cut) => {
        void copy(cut);
      },
      paste: () => {
        void paste();
      },
      selectAll: () => {
        setMany(new Set(stepIds(graph)));
      },
    }),
  );

  const menuOf = (id: string): readonly NodeMenuItem[] => [
    {
      key: 'duplicate',
      label: t('workflowEditor.node.duplicate'),
      shortcut: SHORTCUTS.duplicate,
      disabled: !ready,
      onSelect: () => {
        duplicate(id);
      },
    },
    {
      key: 'rename',
      label: t('workflowEditor.node.rename'),
      shortcut: SHORTCUTS.rename,
      disabled: !ready,
      onSelect: () => {
        setRenaming(id);
      },
    },
    {
      key: 'addAfter',
      label: t('workflowEditor.node.addAfter'),
      onSelect: () => {
        choose(id);
        input.focusPalette();
      },
    },
    {
      key: 'showText',
      label: t('workflowEditor.node.showText'),
      onSelect: () => {
        input.showText(id);
      },
    },
    {
      key: 'remove',
      label: t('workflowEditor.node.remove'),
      shortcut: SHORTCUTS.remove,
      destructive: true,
      disabled: !ready,
      onSelect: () => {
        tools.remove(id);
      },
    },
    ...(input.extraItems?.(id) ?? []),
  ];

  const editing: CanvasEditing = {
    selection,
    onSelectMany: (ids) => {
      if (ids.length <= 1) {
        choose(ids[0] ?? null);
        return;
      }
      setMany(new Set(ids));
      // Several chosen: the one the keys go from stays, or becomes the first of them.
      if (selected === null || !ids.includes(selected)) {
        input.choose(ids[0] as string);
      }
    },
    onMovedMany: tools.moveMany,
    onInsertAsk: (edge, at) => {
      setInserting({ edge, at });
    },
    menuOf,
    renaming,
    onRenamed: (id, name) => {
      setRenaming(null);
      if (name !== null && said(tools.rename(id, name.trim()))) {
        choose(name.trim());
      }
    },
    onNoteAdd: tools.addNote,
    onNoteEdit: tools.editNote,
    onNoteMove: tools.moveNote,
    onNoteRemove: tools.removeNote,
    searching,
    onSearchClose: () => {
      setSearching(false);
    },
    labelOf: (node: WorkflowGraphNode) => actionLabel(t, input.actions, node),
  };

  const insertMenu =
    inserting === null ? null : (
      <InsertMenu
        at={inserting.at}
        actions={input.actions}
        onClose={() => {
          setInserting(null);
        }}
        onPick={(action) => {
          setInserting(null);
          const added = said(tools.insertOn(inserting.edge, action.action, action.starter));
          if (added !== null) {
            choose(added);
          }
        }}
      />
    );

  return { editing, selection, choose, insertMenu };
}

/** The words of a node's action: the catalogue's label, or the word of its kind. */
function actionLabel(
  t: ReturnType<typeof useTranslation>['t'],
  actions: readonly WorkflowAction[],
  node: WorkflowGraphNode,
): string {
  const action = actions.find((each) => each.action === node.action);
  return action === undefined ? t(KIND_LOOKS[node.kind].key) : catalogText(t, action.labelKey);
}

/** What the shortcuts of the canvas act on. */
export interface CanvasCommandsInput {
  readonly ready: boolean;
  readonly some: boolean;
  one(): string | null;
  remove(): void;
  duplicate(id: string): void;
  rename(id: string): void;
  find(): void;
  copy(cut: boolean): void;
  paste(): void;
  selectAll(): void;
}

/** A shortcut of the canvas — live only with the focus in it or in the palette (D-03). */
function canvasKey(key: string): readonly Omit<Keybinding, 'command'>[] {
  return [{ key, context: 'workflowEditor' }];
}

/** The commands of the canvas, each with its shortcut (plan 40, B-08…B-11). */
export function canvasCommands(input: CanvasCommandsInput): CommandDeclaration[] {
  const withOne = (run: (id: string) => void) => () => {
    const id = input.one();
    if (id !== null) {
      run(id);
    }
  };
  return [
    {
      id: 'workflowEditor.removeSteps',
      labelKey: 'workflowEditor.command.removeSteps',
      category: 'file',
      when: () => input.ready && input.some,
      run: input.remove,
      keys: canvasKey('Delete'),
    },
    {
      id: 'workflowEditor.duplicateStep',
      labelKey: 'workflowEditor.command.duplicateStep',
      category: 'file',
      when: () => input.ready && input.one() !== null,
      run: withOne(input.duplicate),
      keys: canvasKey('Mod+D'),
    },
    {
      id: 'workflowEditor.renameStep',
      labelKey: 'workflowEditor.command.renameStep',
      category: 'file',
      when: () => input.ready && input.one() !== null,
      run: withOne(input.rename),
      keys: canvasKey('F2'),
    },
    {
      id: 'workflowEditor.findStep',
      labelKey: 'workflowEditor.command.findStep',
      category: 'view',
      run: input.find,
      keys: canvasKey('Mod+F'),
    },
    {
      id: 'workflowEditor.copySteps',
      labelKey: 'workflowEditor.command.copySteps',
      category: 'file',
      when: () => input.some,
      run: () => {
        input.copy(false);
      },
      keys: canvasKey('Mod+C'),
    },
    {
      id: 'workflowEditor.cutSteps',
      labelKey: 'workflowEditor.command.cutSteps',
      category: 'file',
      when: () => input.ready && input.some,
      run: () => {
        input.copy(true);
      },
      keys: canvasKey('Mod+X'),
    },
    {
      id: 'workflowEditor.pasteSteps',
      labelKey: 'workflowEditor.command.pasteSteps',
      category: 'file',
      when: () => input.ready,
      run: input.paste,
      keys: canvasKey('Mod+V'),
    },
    {
      id: 'workflowEditor.selectAllSteps',
      labelKey: 'workflowEditor.command.selectAllSteps',
      category: 'view',
      run: input.selectAll,
      keys: canvasKey('Mod+A'),
    },
  ];
}
