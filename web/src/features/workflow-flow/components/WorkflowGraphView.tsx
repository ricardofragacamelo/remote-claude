import '@xyflow/react/dist/style.css';

import { useCallback, useEffect, useMemo, useRef } from 'react';
import {
  Background,
  Controls,
  MarkerType,
  MiniMap,
  Position,
  ReactFlow,
  ReactFlowProvider,
  useReactFlow,
} from '@xyflow/react';
import type { Connection, OnNodeDrag } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraphNode } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import { useTheme } from '@/shared/hooks/useTheme';
import { closedGroups, hiddenBy, nodeTowards } from '../lib/flow-graph';
import type { DrawnState } from '../lib/flow-graph';
import { ACTION_DRAG, MINIMAP_FROM } from '../types/flow';
import type { WorkflowGraphViewProps } from '../types/flow';
import { FlowEdge } from './FlowEdge';
import type { FlowEdgeType } from './FlowEdge';
import { FlowNode } from './FlowNode';
import type { FlowNodeData, FlowNodeType } from './FlowNode';

const NODE_TYPES = { flow: FlowNode };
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
    chosen: props.selected === node.id,
    tabbable,
    connectable: props.onLinked !== undefined && props.dimmed !== true,
    draggable: movable(props, node.id),
    ...handlers,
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
      position: {
        x: node.position.x - (parent?.position.x ?? 0),
        y: node.position.y - (parent?.position.y ?? 0),
      },
      ...(parent === undefined ? {} : { parentId: parent.id }),
      width: shut ? CLOSED_SIZE.width : node.position.width,
      height: shut ? CLOSED_SIZE.height : node.position.height,
      hidden: hidden.has(node.id),
      draggable: movable(props, node.id),
      sourcePosition: Position.Bottom,
      targetPosition: Position.Top,
      data: dataOf(props, node, shut, node.id === stop, handlers),
    };
  });
}

function flowEdges(props: WorkflowGraphViewProps, hidden: ReadonlySet<string>): FlowEdgeType[] {
  const walked = props.walked ?? NO_COUNTS;
  const highlighted = props.highlighted ?? NO_SET;
  return props.graph.edges.map((edge) => ({
    id: edge.id,
    source: edge.from,
    target: edge.to,
    type: 'flow',
    hidden: hidden.has(edge.from) || hidden.has(edge.to),
    markerEnd: { type: MarkerType.ArrowClosed },
    data: { edge, count: walked.get(edge.id) ?? 0, highlighted: highlighted.has(edge.id) },
  }));
}

/** The gestures that edit, as React Flow hands them: a node dragged, two nodes linked (B-16, B-17). */
export function gestures(props: Pick<WorkflowGraphViewProps, 'onMoved' | 'onLinked'>) {
  const dragged: OnNodeDrag<FlowNodeType> = (_, node) => {
    props.onMoved?.(node.id, Math.round(node.position.x), Math.round(node.position.y));
  };
  const linked = (connection: Connection): void => {
    props.onLinked?.(connection.source, connection.target);
  };
  return { dragged, linked };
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
  const nodes = useMemo(
    () => flowNodes(props, closed, { onChoose: onSelect, onOpen: open, onKey }),
    [props, closed, onSelect, open, onKey],
  );
  const edges = useMemo(() => flowEdges(props, hiddenBy(graph, closed)), [props, graph, closed]);
  const chosen = graph.nodes.find((node) => node.id === selected);
  const { dragged, linked } = gestures(props);
  const latestDrop = useRef(props.onDropAction);
  useEffect(() => {
    latestDrop.current = props.onDropAction;
  });

  // An action of the palette dropped here adds its step (B-16) — a listener of the element, the
  // canvas being no control of its own.
  useEffect(() => {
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
      <ReactFlow<FlowNodeType, FlowEdgeType>
        nodes={nodes}
        edges={edges}
        nodeTypes={NODE_TYPES}
        edgeTypes={EDGE_TYPES}
        forceColorMode={theme}
        onNodeDragStop={dragged}
        onConnect={linked}
        onPaneClick={() => {
          onSelect(null);
        }}
        nodesConnectable={props.onLinked !== undefined && props.dimmed !== true}
        nodesFocusable={false}
        edgesFocusable={false}
        elementsSelectable={false}
        fitView
        fitViewOptions={{ maxZoom: 1.2 }}
        minZoom={0.1}
        maxZoom={2}
        proOptions={{ hideAttribution: true }}
      >
        <Background />
        <Controls showInteractive={false} aria-label={t('workflowFlow.canvas.controls')} />
        {stepCount(graph) >= MINIMAP_FROM && (
          <MiniMap pannable zoomable ariaLabel={t('workflowFlow.canvas.minimap')} />
        )}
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
