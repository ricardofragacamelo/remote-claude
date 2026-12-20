import type { WorkflowGraph, WorkflowGraphEdge, WorkflowGraphNode } from '@remote-claude/contracts';

import type { DrawnState } from '../lib/flow-graph';

/** The share of failures of a step, in three bands — or none with no history (plan 42, S-100, S-101). */
export type FailureBand = 'low' | 'medium' | 'high' | 'none';

/** What the layer "where it fails most" puts on a node: its band, its numbers, and its tooltip. */
export interface FailureMark {
  readonly band: FailureBand;
  /** Translated: "20 % · 3.2 s · US$ 0.12", or "no data". */
  readonly text: string;
  /** Translated: the last failure and the split by agent. */
  readonly tip: string;
}

/** What a step of a comparison is to the text before: new, taken out, or saying something else (plan 41). */
export type ChangeMark = 'added' | 'removed' | 'changed';

/**
 * Where the "+" of a link was pressed, on the screen: the middle of its bottom, and how tall it is —
 * the list it opens goes below it or, with no room, above it, never over it (the release of the
 * press would choose what lies under it).
 */
export interface InsertAt {
  readonly x: number;
  readonly y: number;
  /** The height of the "+" above [y] — none for a point. */
  readonly height?: number;
}

/** What the canvas draws over the graph, and what it tells. */
export interface WorkflowGraphViewProps {
  readonly graph: WorkflowGraph;
  /** The accessible name of the canvas — translated. */
  readonly label: string;
  readonly selected: string | null;
  onSelect(id: string | null): void;
  /** Enter on a node, or a double click: open what it is (S-38). */
  onOpen?(id: string): void;
  /** In a run: the state of each node, the edges walked and where it is. */
  readonly states?: ReadonlyMap<string, DrawnState>;
  readonly walked?: ReadonlyMap<string, number>;
  readonly current?: string | null;
  /** The nodes and the edges to stand out — the path of a dry-run. */
  readonly highlighted?: ReadonlySet<string>;
  /** The steps a test failed on purpose — their own mark, never a real failure's (plan 42, S-72). */
  readonly simulated?: ReadonlySet<string>;
  /** "Where it fails most" (plan 42, B-16): the band of each step and what its history says. */
  readonly failures?: ReadonlyMap<string, FailureMark>;
  /** The groups the person closed and opened — view state, never the workflow's (S-83). */
  readonly closedByPerson?: ReadonlySet<string>;
  readonly openedByPerson?: ReadonlySet<string>;
  onToggleGroup?(id: string): void;
  /** Greyed, and no gesture edits: the text does not read (S-63). */
  readonly dimmed?: boolean;
  /** The gestures that edit: dragging a node to a place, linking two nodes (F3). */
  onMoved?(id: string, x: number, y: number): void;
  onLinked?(from: string, to: string): void;
  /** An action of the palette dropped on the canvas (B-16) — the drag carries its name. */
  onDropAction?(action: string): void;
  /** What a canvas with no step teaches — the editor's "drag an action here" (plan 39, S-62). */
  readonly emptyHint?: string;
  /** The editing of plan 40 on the canvas — absent in a run, and while the text does not read. */
  readonly editing?: CanvasEditing;
  /** In a comparison (plan 41, B-08): the mark of each step, and the links that are new. */
  readonly marks?: ReadonlyMap<string, ChangeMark>;
  readonly newLinks?: ReadonlySet<string>;
}

/** One item of the menu of a node (plan 40, B-08): its words, its shortcut, and what it does. */
export interface NodeMenuItem {
  readonly key: string;
  readonly label: string;
  /** The shortcut, as the bar shows it — `Del`, `Ctrl+D`. */
  readonly shortcut?: string;
  readonly destructive?: boolean;
  readonly disabled?: boolean;
  onSelect(): void;
}

/** A node moved, as a drag of several hands them over. */
export interface Move {
  readonly id: string;
  readonly x: number;
  readonly y: number;
}

/** The gestures of plan 40 the editor gives the canvas (B-07…B-12). */
export interface CanvasEditing {
  /** The steps chosen together (B-09) — `selected` is the one the keys go from. */
  readonly selection: ReadonlySet<string>;
  onSelectMany(ids: readonly string[]): void;
  /** Several nodes dragged together — one edit, one undo (S-43). */
  onMovedMany(moves: readonly Move[]): void;
  /**
   * The "+" of a link pressed (B-07): the editor opens its list of actions at [at], on the screen —
   * outside the drawing, which may draw its links anew while the list is open.
   */
  onInsertAsk(edge: WorkflowGraphEdge, at: InsertAt): void;
  /** The items of the menu of a node (B-08). */
  menuOf(id: string): readonly NodeMenuItem[];
  /** The step being renamed in place, and its end — `null` when it was given up (B-08). */
  readonly renaming: string | null;
  onRenamed(id: string, name: string | null): void;
  /** The notes of the canvas (B-12). */
  onNoteAdd(x: number, y: number): void;
  onNoteEdit(id: string, text: string): void;
  onNoteMove(id: string, x: number, y: number): void;
  onNoteRemove(id: string): void;
  /** The search of a step (B-11): open, how to close it, and the words of a node's action. */
  readonly searching: boolean;
  onSearchClose(): void;
  labelOf(node: WorkflowGraphNode): string;
}

/**
 * The zoom below which a node is drawn shorter (plan 40, D-15): under `compact`, its icon and name;
 * under `strip`, the band of its category with its name.
 */
export const SEMANTIC_ZOOM = { compact: 0.6, strip: 0.35 } as const;

/** How much of a node the zoom lets the canvas draw. */
export type NodeForm = 'full' | 'compact' | 'strip';

/** The form of a node at [zoom] — the thresholds of {@link SEMANTIC_ZOOM}. */
export function nodeFormAt(zoom: number): NodeForm {
  if (zoom < SEMANTIC_ZOOM.strip) {
    return 'strip';
  }
  return zoom < SEMANTIC_ZOOM.compact ? 'compact' : 'full';
}

/** The minimap shows from this many steps up; a small flow fits the screen without it (plan 39, S-61). */
export const MINIMAP_FROM = 13;

/** What the palette's drag carries to the canvas (plan 36, B-16). */
export const ACTION_DRAG = 'application/x-workflow-action';
