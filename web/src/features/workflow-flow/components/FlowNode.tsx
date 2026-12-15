import { Handle, Position } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import type { TFunction } from 'i18next';
import type { WorkflowGraphNode } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import type { NodeState } from '../lib/flow-graph';
import { CATEGORY_LOOKS, KIND_LOOKS, STATE_LOOKS, categoryOf, nodeName } from '../lib/flow-words';
import { ErrorCount, StateBadge } from './StateBadge';

/** What a node of the canvas carries: the node of the graph and how the screen sees it now. */
export interface FlowNodeData extends Record<string, unknown> {
  readonly node: WorkflowGraphNode;
  readonly state: NodeState | null;
  readonly visits: number;
  readonly current: boolean;
  readonly closed: boolean;
  readonly highlighted: boolean;
  readonly chosen: boolean;
  /** The one node Tab reaches — the chosen one, or the first (a roving tab stop, S-38). */
  readonly tabbable: boolean;
  readonly connectable: boolean;
  readonly draggable: boolean;
  /** A click chooses the node; a double click opens it — or opens and closes a group. */
  onChoose(id: string): void;
  onOpen(id: string): void;
  /** A key pressed on the node: the arrows, Enter and Esc (S-38). */
  onKey(id: string, event: React.KeyboardEvent): void;
}

export type FlowNodeType = Node<FlowNodeData, 'flow'>;

const SHAPES = {
  pill: 'rounded-full border-l-[3px]',
  box: 'rounded-md border-l-4',
  diamond: 'rounded-md border-l-4 border-dashed',
  round: 'rounded-full justify-center',
  frame: 'rounded-lg bg-muted/30 items-start',
  ghost: 'rounded-md border-dashed opacity-80',
} as const;

/** The border of a node: its state in a run, its errors in the editor, the plain one otherwise. */
function borderOf(data: FlowNodeData): string {
  if (data.state !== null) {
    return STATE_LOOKS[data.state].tone;
  }
  return data.node.errors.length > 0 ? 'border-destructive' : 'border-border';
}

/** The classes of a node: its shape, its category, its state, chosen, on the path, unreachable, running. */
function classesOf(data: FlowNodeData): string {
  const look = KIND_LOOKS[data.node.kind];
  const frame = data.node.kind === 'group' && !data.closed;
  return cn(
    'nopan flex h-full w-full gap-2 border bg-card px-2.5 py-1.5 text-ui-sm text-card-foreground',
    'shadow-sm outline-none transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring',
    !data.draggable && 'nodrag',
    frame ? 'flex-col' : 'items-center',
    SHAPES[look.shape],
    borderOf(data),
    !frame && CATEGORY_LOOKS[categoryOf(data.node.kind)].stripe,
    data.chosen && 'ring-2 ring-ring ring-offset-2',
    data.highlighted && 'shadow-[0_0_0_3px] shadow-primary/40',
    data.node.unreachable && 'opacity-60',
    data.state === 'running' && 'motion-safe:animate-pulse',
  );
}

/** The name a screen reader hears: the step, its kind and — in a run — its state. */
function useLabel(data: FlowNodeData): { name: string; label: string; kind: string } {
  const { t } = useTranslation();
  const kind = t(KIND_LOOKS[data.node.kind].key);
  const name = nodeName(data.node, kind);
  const label =
    data.state === null
      ? t('workflowFlow.node.label', { name, kind })
      : t('workflowFlow.node.labelState', { name, kind, state: t(STATE_LOOKS[data.state].key) });
  return { name, label, kind };
}

/** The tooltip of a node: its whole name, and the messages of its errors (plan 39, S-66, S-68). */
function tipOf(t: TFunction, name: string, node: WorkflowGraphNode): string {
  return [name, ...node.errors.map((issue) => t(issue.messageKey, issue.params))].join('\n');
}

/** The handle of a link — drawn always, so the edges have their ends; seen only where linking is on. */
function Link({ type, on }: { readonly type: 'source' | 'target'; readonly on: boolean }) {
  return (
    <Handle
      type={type}
      position={type === 'target' ? Position.Top : Position.Bottom}
      isConnectable={on}
      className={on ? undefined : 'invisible'}
    />
  );
}

/** The notes under the name: how many steps a closed group holds, a step no run reaches. */
function NodeNotes({ data }: { readonly data: FlowNodeData }): React.JSX.Element {
  const { t } = useTranslation();
  const count = data.node.params['count'];
  return (
    <>
      {data.node.kind === 'group' && data.closed && (
        <span className="text-muted-foreground">
          {t('workflowFlow.node.steps', { count: typeof count === 'number' ? count : 0 })}
        </span>
      )}
      {data.node.unreachable && (
        <span className="text-muted-foreground">{t('workflowFlow.node.unreachable')}</span>
      )}
    </>
  );
}

/**
 * One node of the flow (plan 36, B-09; web/03 §editor de workflow e fluxo): its kind as a shape, an
 * icon and a word; its state — in a run — as a colour, an icon and a word, always the three (D-15);
 * its errors as an icon and a count; "is here" on the node the run is at. A group is a frame around
 * its steps, or — closed — a box with how many steps it holds.
 */
export function FlowNode({ data }: NodeProps<FlowNodeType>): React.JSX.Element {
  const { t } = useTranslation();
  const { node } = data;
  const KindIcon = KIND_LOOKS[node.kind].icon;
  const { name, label, kind } = useLabel(data);

  return (
    <div
      role="button"
      tabIndex={data.tabbable ? 0 : -1}
      data-node={node.id}
      data-kind={node.kind}
      data-state={data.state ?? undefined}
      aria-label={label}
      aria-pressed={data.chosen}
      aria-current={data.current ? 'step' : undefined}
      style={{ pointerEvents: 'all' }}
      onClick={() => {
        data.onChoose(node.id);
      }}
      onDoubleClick={() => {
        data.onOpen(node.id);
      }}
      onKeyDown={(event) => {
        data.onKey(node.id, event);
      }}
      className={classesOf(data)}
    >
      <Link type="target" on={data.connectable} />
      <div className="flex min-w-0 flex-1 items-center gap-2" title={tipOf(t, name, node)}>
        <span
          className={cn(
            'flex size-7 shrink-0 items-center justify-center rounded',
            CATEGORY_LOOKS[categoryOf(node.kind)].tile,
          )}
        >
          <KindIcon aria-hidden className="size-4" />
        </span>
        {KIND_LOOKS[node.kind].shape === 'round' ? (
          // A round node — the end, a failure — is its icon; its word still read and hovered.
          <span className="sr-only">{name}</span>
        ) : (
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-ui-strong">{name}</span>
            {node.name !== '' && (
              <span className="truncate text-ui-xs text-muted-foreground">{kind}</span>
            )}
          </span>
        )}
        <ErrorCount count={node.errors.length} className="ml-auto shrink-0" />
      </div>
      <NodeNotes data={data} />
      {data.state !== null && (
        <StateBadge state={data.state} visits={data.visits} className="ml-auto" />
      )}
      {data.current && (
        <span className="rounded bg-primary px-1 text-primary-foreground">
          {t('workflowFlow.node.here')}
        </span>
      )}
      <Link type="source" on={data.connectable} />
    </div>
  );
}
