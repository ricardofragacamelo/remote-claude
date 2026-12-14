import { BaseEdge, EdgeLabelRenderer, getSmoothStepPath } from '@xyflow/react';
import type { Edge, EdgeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import type { WorkflowGraphEdge } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import { EDGE_KEYS } from '../lib/flow-words';

/** What an edge of the canvas carries: the edge of the graph, and whether the run went through it. */
export interface FlowEdgeData extends Record<string, unknown> {
  readonly edge: WorkflowGraphEdge;
  /** How many times the run went through it — `0` when it did not, or outside a run. */
  readonly count: number;
  readonly highlighted: boolean;
}

export type FlowEdgeType = Edge<FlowEdgeData, 'flow'>;

/** The stroke of each kind of edge — the legend explains each (S-36). */
const STROKES: Readonly<Record<WorkflowGraphEdge['kind'], string>> = {
  next: 'stroke-muted-foreground',
  branch: 'stroke-muted-foreground',
  else: 'stroke-muted-foreground [stroke-dasharray:6_4]',
  loopBack: 'stroke-primary [stroke-dasharray:2_4]',
  error: 'stroke-destructive',
  exhausted: 'stroke-warning [stroke-dasharray:6_4]',
};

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
          STROKES[data.edge.kind],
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
    </>
  );
}
