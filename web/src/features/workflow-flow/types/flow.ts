import type { WorkflowGraph } from '@remote-claude/contracts';

import type { DrawnState } from '../lib/flow-graph';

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
}

/** The minimap shows from this many steps up; a small flow fits the screen without it (plan 39, S-61). */
export const MINIMAP_FROM = 13;

/** What the palette's drag carries to the canvas (plan 36, B-16). */
export const ACTION_DRAG = 'application/x-workflow-action';
