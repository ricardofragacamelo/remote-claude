import '@xyflow/react/dist/style.css';

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  Panel,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import type { Connection, Node, NodeChange, OnNodeDrag } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraphNode } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import { useTheme } from '@/shared/hooks/useTheme';
import { closedGroups, hiddenBy, nodeTowards } from '../lib/flow-graph';
import type { DrawnState } from '../lib/flow-graph';
import { ACTION_DRAG, MINIMAP_FROM } from '../types/flow';
import type { CanvasEditing, Move, WorkflowGraphViewProps } from '../types/flow';
import { FlowEdge } from './FlowEdge';
import type { FlowEdgeType } from './FlowEdge';
import { FlowNode } from './FlowNode';
import type { FlowNodeData, FlowNodeType } from './FlowNode';
import { FlowNoteNode, NOTE_PREFIX } from './FlowNoteNode';
import type { FlowNoteType } from './FlowNoteNode';
import { FlowSearch } from './FlowSearch';

const NODE_TYPES = { flow: FlowNode, note: FlowNoteNode };
/** The size a note is drawn at (plan 40, B-12). */
const NOTE_SIZE = { width: 200, height: 110 } as const;
/** Every node the canvas draws: the steps and the notes. */
type CanvasNode = FlowNodeType | FlowNoteType;
const EDGE_TYPES = { flow: FlowEdge };
const NO_SET: ReadonlySet<string> = new Set();
const NO_STATES: ReadonlyMap<string, DrawnState> = new Map<string, DrawnState>();
const NO_COUNTS: ReadonlyMap<string, number> = new Map<string, number>();
const CLOSED_SIZE = { width: 220, height: 64 } as const;

/** What every node's data shares — the handlers of the canvas. */
interface Handlers {
  readonly onChoose: FlowNodeData['onChoose'];
  readonly onOpen: FlowNodeData['onOpen'];
  readonly onKey: FlowNodeData['onKey'];
}

/** Whether a node may be dragged: a step, when the canvas edits and the text reads. */
function movable(props: WorkflowGraphViewProps, id: string): boolean {
  return props.onMoved !== undefined && props.dimmed !== true && !id.startsWith('$');
}

/** Whether the editing of plan 40 has the node among the steps chosen together (B-09). */
function picked(props: WorkflowGraphViewProps, id: string): boolean {
  return props.editing?.selection.has(id) ?? false;
}

/** The data of one node: the node, its state in a run, and how the screen sees it now. */
function dataOf(
  props: WorkflowGraphViewProps,
  node: WorkflowGraphNode,
  closed: boolean,
  tabbable: boolean,
  handlers: Handlers,
): FlowNodeData {
  const state = (props.states ?? NO_STATES).get(node.id);
  return {
    node,
    state: state?.state ?? null,
    visits: state?.visits ?? 0,
    current: props.current === node.id,
    closed,
    highlighted: (props.highlighted ?? NO_SET).has(node.id),
    chosen: props.selected === node.id || picked(props, node.id),
    tabbable,
    connectable: props.onLinked !== undefined && props.dimmed !== true,
    draggable: movable(props, node.id),
    direction: props.graph.direction === 'right' ? 'right' : 'down',
    ...markOf(props.marks, node.id),
    ...simulatedOf(props.simulated, node.id),
    ...failureOf(props.failures, node.id),
    ...handlers,
    ...editingOf(props.editing, node.id),
  };
}

/** The mark of "where it fails most" of a step — nothing with the layer off (plan 42, B-16). */
function failureOf(
  failures: WorkflowGraphViewProps['failures'],
  id: string,
): Pick<FlowNodeData, 'failure'> {
  const mark = failures?.get(id);
  return mark === undefined ? {} : { failure: mark };
}

/** The failure a test made on purpose of a step — nothing outside a test (plan 42, S-72). */
function simulatedOf(
  simulated: WorkflowGraphViewProps['simulated'],
  id: string,
): Pick<FlowNodeData, 'simulated'> {
  return simulated?.has(id) === true ? { simulated: true } : {};
}

/** The mark of a step in a comparison — nothing outside one (plan 41, B-08). */
function markOf(marks: WorkflowGraphViewProps['marks'], id: string): Pick<FlowNodeData, 'mark'> {
  const mark = marks?.get(id);
  return mark === undefined ? {} : { mark };
}

/** What the editing of plan 40 adds to a step's node: its menu and its name edited in place. */
function editingOf(
  editing: CanvasEditing | undefined,
  id: string,
): Pick<FlowNodeData, 'menu' | 'renaming' | 'onRenamed'> {
  if (editing === undefined || id.startsWith('$')) {
    return {};
  }
  return {
    menu: editing.menuOf(id),
    renaming: editing.renaming === id,
    onRenamed: editing.onRenamed,
  };
}

/** The notes of the canvas as nodes (plan 40, B-12) — read in a run, edited in the editor. */
function noteNodes(props: WorkflowGraphViewProps): FlowNoteType[] {
  const { editing } = props;
  return (props.graph.notes ?? []).map((note) => ({
    id: `${NOTE_PREFIX}${note.id}`,
    type: 'note',
    position: { x: note.x, y: note.y },
    width: NOTE_SIZE.width,
    height: NOTE_SIZE.height,
    draggable: editing !== undefined,
    selectable: false,
    zIndex: -1,
    data:
      editing === undefined
        ? { note }
        : { note, onEdit: editing.onNoteEdit, onRemove: editing.onNoteRemove },
  }));
}

/** Where links leave a node and come into it — on the sides when the drawing flows right (D-05). */
function sidesOf(
  direction: string | undefined,
): Pick<FlowNodeType, 'sourcePosition' | 'targetPosition'> {
  return direction === 'right'
    ? { sourcePosition: Position.Right, targetPosition: Position.Left }
    : { sourcePosition: Position.Bottom, targetPosition: Position.Top };
}

/** Where a node is drawn and its size: inside its parent, and small when it is a group closed. */
function placeOf(
  node: WorkflowGraphNode,
  parent: WorkflowGraphNode | undefined,
  shut: boolean,
): Pick<FlowNodeType, 'position' | 'width' | 'height' | 'parentId'> {
  return {
    position: {
      x: node.position.x - (parent?.position.x ?? 0),
      y: node.position.y - (parent?.position.y ?? 0),
    },
    ...(parent === undefined ? {} : { parentId: parent.id }),
    width: shut ? CLOSED_SIZE.width : node.position.width,
    height: shut ? CLOSED_SIZE.height : node.position.height,
  };
}

/** The nodes of the graph as React Flow draws them: a child placed inside its parent. */
function flowNodes(
  props: WorkflowGraphViewProps,
  closed: ReadonlySet<string>,
  handlers: Handlers,
): FlowNodeType[] {
  const { graph } = props;
  const hidden = hiddenBy(graph, closed);
  const byId = new Map(graph.nodes.map((node) => [node.id, node]));
  const stop = props.selected ?? graph.nodes[0]?.id ?? null;
  return graph.nodes.map((node) => {
    const parent = node.group === null ? undefined : byId.get(node.group);
    const shut = closed.has(node.id);
    return {
      id: node.id,
      type: 'flow',
      ...placeOf(node, parent, shut),
      hidden: hidden.has(node.id),
      draggable: movable(props, node.id),
      selected: picked(props, node.id),
      ...sidesOf(props.graph.direction),
      data: dataOf(props, node, shut, node.id === stop, handlers),
    };
  });
}

/** Whether a step can go on a link: not on a loop back, and not out of an end or a ghost (B-07). */
function insertable(edge: WorkflowGraphViewProps['graph']['edges'][number]): boolean {
  return edge.kind !== 'loopBack' && (edge.from === '$trigger' || !edge.from.startsWith('$'));
}

function flowEdges(props: WorkflowGraphViewProps, hidden: ReadonlySet<string>): FlowEdgeType[] {
  const walked = props.walked ?? NO_COUNTS;
  const highlighted = props.highlighted ?? NO_SET;
  const { editing } = props;
  return props.graph.edges.map((edge) => ({
    id: edge.id,
    source: edge.from,
    target: edge.to,
    type: 'flow',
    hidden: hidden.has(edge.from) || hidden.has(edge.to),
    markerEnd: { type: MarkerType.ArrowClosed },
    data: {
      edge,
      count: walked.get(edge.id) ?? 0,
      highlighted: highlighted.has(edge.id),
      fresh: props.newLinks?.has(edge.id) ?? false,
      ...(editing === undefined || !insertable(edge)
        ? {}
        : {
            insert: (at: { x: number; y: number }) => {
              editing.onInsertAsk(edge, at);
            },
          }),
    },
  }));
}

/** The steps chosen once the canvas's changes of selection are applied — the notes never. */
function chosenAfter(
  selection: ReadonlySet<string>,
  changes: Iterable<NodeChange<CanvasNode>>,
): Set<string> {
  const chosen = new Set(selection);
  for (const change of changes) {
    if (change.type === 'select' && !change.id.startsWith(NOTE_PREFIX)) {
      if (change.selected) {
        chosen.add(change.id);
      } else {
        chosen.delete(change.id);
      }
    }
  }
  return chosen;
}

/** Where a node was dropped, in whole pixels. */
function moveOf(node: Node): Move {
  return { id: node.id, x: Math.round(node.position.x), y: Math.round(node.position.y) };
}

/**
 * The gestures that edit, as React Flow hands them: a node dragged — or several, one edit (plan 40,
 * S-43) —, a note dragged, two nodes linked (B-16, B-17).
 */
export function gestures(
  props: Pick<WorkflowGraphViewProps, 'onMoved' | 'onLinked' | 'editing'>,
  /** Whether the last press of the pointer on the canvas held Shift — the lasso, Shift+click. */
  withShift: () => boolean = () => true,
) {
  const dragged: OnNodeDrag<CanvasNode> = (_, node, moved) => {
    const all = (moved.length === 0 ? [node] : moved).map(moveOf);
    const notes = all.filter((each) => each.id.startsWith(NOTE_PREFIX));
    const steps = all.filter((each) => !each.id.startsWith(NOTE_PREFIX));
    for (const note of notes) {
      props.editing?.onNoteMove(note.id.slice(NOTE_PREFIX.length), note.x, note.y);
    }
    if (steps.length > 1 && props.editing !== undefined) {
      props.editing.onMovedMany(steps);
    } else if (steps[0] !== undefined) {
      props.onMoved?.(steps[0].id, steps[0].x, steps[0].y);
    }
  };
  const linked = (connection: Connection): void => {
    props.onLinked?.(connection.source, connection.target);
  };
  // The canvas proposes its selection as changes of its nodes — the lasso, Shift+click. Several
  // chosen are the editor's choice of many; one or none stay the editor's own (a click, the empty
  // canvas), for the canvas also proposes one each time its nodes change.
  const selectionChanged = (changes: Iterable<NodeChange<CanvasNode>>): void => {
    const { editing } = props;
    // Only a press with Shift chooses on the canvas: any other is a click the editor answers.
    if (editing === undefined || !withShift()) {
      return;
    }
    const chosen = chosenAfter(editing.selection, changes);
    const same =
      chosen.size === editing.selection.size &&
      [...chosen].every((id) => editing.selection.has(id));
    if (!same && chosen.size > 0 && (chosen.size > 1 || editing.selection.size > 1)) {
      editing.onSelectMany([...chosen]);
    }
  };
  return { dragged, linked, selectionChanged };
}

const ARROWS: Readonly<Record<string, 'up' | 'down' | 'left' | 'right'>> = {
  ArrowUp: 'up',
  ArrowDown: 'down',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};

/** The element of a node of this canvas. */
function elementOf(holder: HTMLElement | null, id: string): HTMLElement | null {
  return holder?.querySelector<HTMLElement>(`[data-node="${CSS.escape(id)}"]`) ?? null;
}

/** The keys of the canvas, on the node that has the focus (S-38). */
function useKeys(props: WorkflowGraphViewProps, holder: React.RefObject<HTMLDivElement | null>) {
  const flow = useReactFlow();
  const { graph, onSelect, onOpen, onToggleGroup } = props;

  const open = useCallback(
    (id: string) => {
      if (graph.nodes.find((node) => node.id === id)?.kind === 'group') {
        onToggleGroup?.(id);
      } else {
        onOpen?.(id);
      }
    },
    [graph, onOpen, onToggleGroup],
  );

  const onKey = useCallback(
    (id: string, event: React.KeyboardEvent) => {
      const direction = ARROWS[event.key];
      if (direction !== undefined) {
        event.preventDefault();
        const next = nodeTowards(graph, id, direction);
        if (next !== null) {
          onSelect(next);
          elementOf(holder.current, next)?.focus();
          // No animation: the move is the key's, and a transition would outlive a quick press.
          void flow.fitView({ nodes: [{ id: next }], maxZoom: 1.2 });
        }
      } else if (event.key === 'Enter') {
        event.preventDefault();
        open(id);
      } else if (event.key === 'Escape') {
        onSelect(null);
        (event.currentTarget as HTMLElement).blur();
      }
    },
    [graph, onSelect, open, flow, holder],
  );

  return { open, onKey };
}

function Canvas(props: WorkflowGraphViewProps): React.JSX.Element {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const holder = useRef<HTMLDivElement>(null);
  const { graph, selected, onSelect } = props;
  const { open, onKey } = useKeys(props, holder);
  const closed = useMemo(
    () => closedGroups(graph, props.closedByPerson ?? NO_SET, props.openedByPerson ?? NO_SET),
    [graph, props.closedByPerson, props.openedByPerson],
  );
  const nodes = useMemo<CanvasNode[]>(
    () => [
      ...noteNodes(props),
      ...flowNodes(props, closed, { onChoose: onSelect, onOpen: open, onKey }),
    ],
    [props, closed, onSelect, open, onKey],
  );
  const edges = useMemo(() => flowEdges(props, hiddenBy(graph, closed)), [props, graph, closed]);
  const chosen = graph.nodes.find((node) => node.id === selected);
  const shiftPress = useRef(false);
  const { dragged, linked, selectionChanged } = gestures(props);
  const paneClicked = usePaneClick(props);
  const { editing } = props;
  const latestDrop = useRef(props.onDropAction);
  useEffect(() => {
    latestDrop.current = props.onDropAction;
  });

  // An action of the palette dropped here adds its step (B-16) — a listener of the element, the
  // canvas being no control of its own. Laid with the canvas, not after it is painted: one already on
  // screen would let the drop fall through for a moment (plan 40, S-113).
  useLayoutEffect(() => {
    const element = holder.current as HTMLElement;
    const over = (event: DragEvent): void => {
      if (event.dataTransfer?.types.includes(ACTION_DRAG) === true) {
        event.preventDefault();
      }
    };
    const drop = (event: DragEvent): void => {
      const action = event.dataTransfer?.getData(ACTION_DRAG) ?? '';
      if (action !== '') {
        event.preventDefault();
        latestDrop.current?.(action);
      }
    };
    element.addEventListener('dragover', over);
    element.addEventListener('drop', drop);
    return () => {
      element.removeEventListener('dragover', over);
      element.removeEventListener('drop', drop);
    };
  }, []);

  // A node chosen elsewhere — in the list, in the text — is the one the keys go on from.
  useEffect(() => {
    if (selected !== null && holder.current?.contains(document.activeElement) === true) {
      elementOf(holder.current, selected)?.focus();
    }
  }, [selected]);

  return (
    <section
      ref={holder}
      onPointerDownCapture={(event) => {
        shiftPress.current = event.shiftKey;
      }}
      aria-label={props.label}
      aria-describedby="workflow-flow-help"
      className={cn(
        'relative h-full min-h-48 w-full',
        props.dimmed === true && 'opacity-50 grayscale',
      )}
    >
      <p id="workflow-flow-help" className="sr-only">
        {t('workflowFlow.canvas.keys')}
      </p>
      <p aria-live="polite" className="sr-only">
        {chosen === undefined
          ? ''
          : t('workflowFlow.canvas.selected', { name: chosen.name || chosen.id })}
      </p>
      <ReactFlow<CanvasNode, FlowEdgeType>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        forceColorMode={theme}
        onNodeDragStop={dragged}
        onConnect={linked}
        onNodesChange={(changes) => {
          // Only a press with Shift chooses on the canvas: any other is a click the editor answers.
          if (shiftPress.current) {
            selectionChanged(changes);
          }
        }}
        onPaneClick={paneClicked}
        nodesConnectable={props.onLinked !== undefined && props.dimmed !== true}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={editing !== undefined}
        multiSelectionKeyCode="Shift"
        selectionKeyCode="Shift"
        selectNodesOnDrag={false}
        deleteKeyCode={null}
        zoomOnDoubleClick={editing === undefined}
        fitView
        fitViewOptions={{ maxZoom: 1.2 }}
        minZoom={0.1}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background />
        <Controls showInteractive={false} aria-label={t('workflowFlow.canvas.controls')} />
        <CanvasOverlays props={props} holder={holder} />
      </ReactFlow>
      {graph.nodes.length === 0 && (
        <p className="absolute inset-0 grid place-items-center text-muted-foreground">
          {t('workflowFlow.canvas.empty')}
        </p>
      )}
      {graph.nodes.length > 0 && stepCount(graph) === 0 && props.emptyHint !== undefined && (
        <p className="pointer-events-none absolute inset-x-0 top-1/3 text-center text-muted-foreground">
          {props.emptyHint}
        </p>
      )}
    </section>
  );
}

/**
 * A click on the empty canvas: it lets go of the chosen step — and, twice in the editor, writes a note
 * where it was (plan 40, B-12).
 */
function usePaneClick(props: WorkflowGraphViewProps): (event: React.MouseEvent) => void {
  const flow = useReactFlow();
  const { editing, onSelect } = props;
  return (event) => {
    if (event.detail === 2 && editing !== undefined) {
      const at = flow.screenToFlowPosition({ x: event.clientX, y: event.clientY });
      editing.onNoteAdd(Math.round(at.x), Math.round(at.y));
      return;
    }
    onSelect(null);
  };
}

/** The colour of a node on the minimap: none for a note, which is no step (plan 40, S-61). */
function mapColor(node: Node): string {
  return node.type === 'note' ? 'transparent' : 'var(--muted-foreground)';
}

/** What floats over the drawing: the minimap of a large flow, and the search of a step (B-11). */
function CanvasOverlays({
  props,
  holder,
}: {
  readonly props: WorkflowGraphViewProps;
  readonly holder: React.RefObject<HTMLDivElement | null>;
}): React.JSX.Element {
  const { t } = useTranslation();
  const { graph, editing, onSelect } = props;
  return (
    <>
      {stepCount(graph) >= MINIMAP_FROM && (
        <MiniMap
          pannable
          zoomable
          ariaLabel={t('workflowFlow.canvas.minimap')}
          nodeColor={mapColor}
          nodeStrokeColor={mapColor}
        />
      )}
      {editing?.searching === true && (
        <Panel position="top-center">
          <FlowSearch
            nodes={graph.nodes}
            labelOf={editing.labelOf}
            onChoose={onSelect}
            onClose={() => {
              editing.onSearchClose();
              holder.current?.querySelector<HTMLElement>('[data-node][tabindex="0"]')?.focus();
            }}
          />
        </Panel>
      )}
    </>
  );
}

/** How many steps a graph draws — its nodes but the reserved ones, the trigger and the ends. */
function stepCount(graph: WorkflowGraphViewProps['graph']): number {
  return graph.nodes.filter((node) => !node.id.startsWith('$')).length;
}

/**
 * The flow of a workflow, drawn (plan 36, B-09; ADR-029): the graph the backend projects and places,
 * the nodes by kind and the edges by kind, zoom, fit and the minimap; the keyboard — Tab reaches the
 * chosen node (or the first), the arrows go from node to neighbour, Enter opens, Esc leaves (S-38).
 * The editor draws it without a state; the panel of a run, with one (F4). The list of steps is its
 * accessible equal.
 */
export default function WorkflowGraphView(props: WorkflowGraphViewProps): React.JSX.Element {
  return (
    <ReactFlowProvider>
      <Canvas {...props} />
    </ReactFlowProvider>
  );
}
