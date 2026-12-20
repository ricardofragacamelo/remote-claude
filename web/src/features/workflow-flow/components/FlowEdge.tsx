import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath } from '@xyflow/react';
import type { Edge, EdgeProps } from '@xyflow/react';
import { Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraphEdge } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import { EDGE_KEYS } from '../lib/flow-words';
import type { InsertAt } from '../types/flow';

/** What an edge of the canvas carries: the edge of the graph, and whether the run went through it. */
export interface FlowEdgeData extends Record<string, unknown> {
  readonly edge: WorkflowGraphEdge;
  /** How many times the run went through it — `0` when it did not, or outside a run. */
  readonly count: number;
  readonly highlighted: boolean;
  /** A link the text before did not have, in a comparison (plan 41, S-46). */
  readonly fresh?: boolean;
  /** The "+" in the middle pressed, at its place on the screen — absent where no step can go (B-07). */
  readonly insert?: (at: InsertAt) => void;
}

export type FlowEdgeType = Edge<FlowEdgeData, 'flow'>;

/**
 * The stroke of each kind of edge — the legend explains each (S-36). Important, as the canvas's own
 * style sheet, outside every layer, would paint them all the same.
 */
const STROKES: Readonly<Record<WorkflowGraphEdge['kind'], string>> = {
  next: 'stroke-muted-foreground!',
  branch: 'stroke-muted-foreground!',
  else: 'stroke-muted-foreground! [stroke-dasharray:6_4]',
  loopBack: 'stroke-primary! [stroke-dasharray:2_4]',
  error: 'stroke-destructive!',
  exhausted: 'stroke-warning! [stroke-dasharray:6_4]',
};

/** The stroke of a new link in a comparison, whatever its kind: dashed, in the colour of what is added. */
const FRESH = 'stroke-success! [stroke-dasharray:6_4]';

/** The stroke of [edge] — the one of a new link when it is [fresh]. */
export function strokeOf(edge: WorkflowGraphEdge, fresh: boolean): string {
  return fresh ? FRESH : STROKES[edge.kind];
}

/** The text an edge shows: the condition of a branch, "otherwise", ×n of a loop, the reason of a fail. */
export function edgeText(edge: WorkflowGraphEdge, word: string): string | null {
  if (edge.kind === 'branch') {
    return edge.condition;
  }
  if (edge.kind === 'loopBack') {
    return edge.maxVisits === null ? word : `${word} ×${String(edge.maxVisits)}`;
  }
  if (edge.kind === 'next') {
    return edge.reason;
  }
  return word;
}

/** The words of an end of a link: the step's name, or the word of a reserved node. */
function endName(id: string, words: { readonly trigger: string; readonly end: string }): string {
  if (id === '$trigger') {
    return words.trigger;
  }
  return id === '$end' ? words.end : id;
}

/** The point under the middle of [element], on the screen — where its list opens. */
function belowOf(element: Element): InsertAt {
  const box = element.getBoundingClientRect();
  return {
    x: Math.round(box.left + box.width / 2),
    y: Math.round(box.bottom),
    height: Math.round(box.height),
  };
}

/**
 * The "+" of a link (plan 40, B-07; D-07): faint until the pointer or the focus is on it; pressed, it
 * tells the editor where it is, and the editor opens its list of actions there.
 */
function InsertButton({
  edge,
  at,
  onPress,
}: {
  readonly edge: WorkflowGraphEdge;
  readonly at: { readonly x: number; readonly y: number };
  onPress(at: InsertAt): void;
}): React.JSX.Element {
  const { t } = useTranslation();
  const words = { trigger: t('workflowFlow.kind.trigger'), end: t('workflowFlow.kind.end') };
  return (
    <div
      className="nodrag nopan absolute"
      style={{
        transform: `translate(-50%, -50%) translate(${String(at.x)}px, ${String(at.y)}px)`,
        pointerEvents: 'all',
      }}
    >
      <button
        type="button"
        data-insert={edge.id}
        aria-haspopup="menu"
        aria-label={t('workflowFlow.edge.insert', {
          from: endName(edge.from, words),
          to: endName(edge.to, words),
        })}
        // The canvas draws its labels anew when the focus comes in, between the press and the
        // release: a pointer acts on the press, so the button that gets released is never asked.
        onPointerDown={(event) => {
          if (event.button === 0) {
            event.preventDefault();
            onPress(belowOf(event.currentTarget));
          }
        }}
        // Enter and Space: the keys' click, with no pointer under it.
        onClick={(event) => {
          if (event.detail === 0) {
            onPress(belowOf(event.currentTarget));
          }
        }}
        className={cn(
          'flex size-5 items-center justify-center rounded-full border bg-background text-muted-foreground shadow-sm',
          'opacity-40 transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring',
        )}
      >
        <Plus aria-hidden className="size-3" />
      </button>
    </div>
  );
}

/**
 * One edge of the flow (plan 36, B-09): its kind as a stroke, its condition, "otherwise", ×n of a
 * loop back, the error and the exhausted ones apart; in a run, the ones it went through stronger,
 * with how many times (proposal §16.4).
 */
export function FlowEdge(props: EdgeProps<FlowEdgeType>): React.JSX.Element {
  const { t } = useTranslation();
  const [path, labelX, labelY] = getSmoothStepPath({
    sourceX: props.sourceX,
    sourceY: props.sourceY,
    targetX: props.targetX,
    targetY: props.targetY,
    sourcePosition: props.sourcePosition,
    targetPosition: props.targetPosition,
  });
  const data = props.data as FlowEdgeData;
  const text = edgeText(data.edge, t(EDGE_KEYS[data.edge.kind]));
  const walked = data.count > 0;

  return (
    <>
      <BaseEdge
        id={props.id}
        path={path}
        {...(props.markerEnd === undefined ? {} : { markerEnd: props.markerEnd })}
        className={cn(
          strokeOf(data.edge, data.fresh === true),
          walked || data.highlighted ? '[stroke-width:3]' : '[stroke-width:1.5]',
        )}
      />
      {(text !== null || walked) && (
        <EdgeLabelRenderer>
          <span
            data-edge={data.edge.id}
            className="nodrag nopan pointer-events-none absolute max-w-56 truncate rounded bg-background px-1 text-ui-xs text-muted-foreground"
            style={{
              transform: `translate(-50%, -50%) translate(${String(labelX)}px, ${String(labelY)}px)`,
            }}
          >
            {text}
            {walked && ` · ${t('workflowFlow.edge.walked', { count: data.count })}`}
          </span>
        </EdgeLabelRenderer>
      )}
      {data.insert !== undefined && (
        <EdgeLabelRenderer>
          <InsertButton
            edge={data.edge}
            // Under the words of the link, when it has some; else in its middle.
            at={{ x: labelX, y: text === null ? labelY : labelY + 16 }}
            onPress={data.insert}
          />
        </EdgeLabelRenderer>
      )}
    </>
  );
}
