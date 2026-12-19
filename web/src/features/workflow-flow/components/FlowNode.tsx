import { useState } from 'react';
import { Handle, Position, useViewport } from '@xyflow/react';
import type { Node, NodeProps } from '@xyflow/react';
import { useTranslation } from 'react-i18next';
import { FlaskConical } from 'lucide-react';
import type { TFunction } from 'i18next';
import type { WorkflowGraphNode } from '@remote-claude/contracts';

import { cn } from '@/shared/lib/utils';
import type { NodeState } from '../lib/flow-graph';
import {
  CATEGORY_LOOKS,
  KIND_LOOKS,
  MARK_LOOKS,
  STATE_LOOKS,
  categoryOf,
  nodeName,
} from '../lib/flow-words';
import { nodeFormAt } from '../types/flow';
import type { ChangeMark, FailureMark, NodeForm, NodeMenuItem } from '../types/flow';
import { NodeMenu, RenameField } from './NodeMenu';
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
  /** The menu of the node — absent in a run, and for a reserved node (plan 40, B-08). */
  readonly menu?: readonly NodeMenuItem[];
  /** Its name being edited where it is drawn (B-08), and the end of it — `null` given up. */
  readonly renaming?: boolean;
  onRenamed?(id: string, name: string | null): void;
  /** Which way the drawing flows: where a link leaves the node and comes into it (plan 40, D-05). */
  readonly direction?: 'down' | 'right';
  /** What the step is to the text before, in a comparison (plan 41, D-07). */
  readonly mark?: ChangeMark;
  /** A test failed it on purpose (plan 42, S-72). */
  readonly simulated?: boolean;
  /** Its band in "where it fails most" (plan 42, B-16). */
  readonly failure?: FailureMark;
}

/**
 * What makes the node a control: a button pressed when chosen — but not while its name is edited,
 * when the field is the control and a button around it would be a control in a control (axe).
 */
function controlOf(
  data: FlowNodeData,
  label: string,
): Pick<React.HTMLAttributes<HTMLDivElement>, 'role' | 'tabIndex' | 'aria-label' | 'aria-pressed'> {
  if (data.renaming === true) {
    return {};
  }
  return {
    role: 'button',
    tabIndex: data.tabbable ? 0 : -1,
    'aria-label': label,
    'aria-pressed': data.chosen,
  };
}

/** The gestures on a node: a click chooses it, a double click opens it, its menu opens by key or click. */
function handlersOf(
  data: FlowNodeData,
  askMenu: () => void,
): Pick<
  React.HTMLAttributes<HTMLDivElement>,
  'onClick' | 'onDoubleClick' | 'onContextMenu' | 'onKeyDown'
> {
  const id = data.node.id;
  return {
    onClick: (event) => {
      // Shift adds to the choice — the canvas's own selection does it (plan 40, D-08).
      if (!event.shiftKey) {
        data.onChoose(id);
      }
    },
    onDoubleClick: () => {
      data.onOpen(id);
    },
    onContextMenu: (event) => {
      if (data.menu !== undefined) {
        event.preventDefault();
        data.onChoose(id);
        askMenu();
      }
    },
    onKeyDown: (event) => {
      if (data.menu !== undefined && opensMenu(event)) {
        event.preventDefault();
        askMenu();
        return;
      }
      data.onKey(id, event);
    },
  };
}

/** The keys that open the menu of a node, as a right click does (B-08). */
function opensMenu(event: React.KeyboardEvent): boolean {
  return event.key === 'ContextMenu' || (event.key === 'F10' && event.shiftKey);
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
  if (data.mark !== undefined) {
    return MARK_LOOKS[data.mark].tone;
  }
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

/** The word a node adds to its name: its state in a run, its mark in a comparison — or none. */
function wordOf(data: FlowNodeData): string | null {
  if (data.state !== null) {
    return STATE_LOOKS[data.state].key;
  }
  if (data.simulated === true) {
    return 'workflowFlow.node.simulated';
  }
  return data.mark === undefined ? null : MARK_LOOKS[data.mark].key;
}

/** The tone of each band: green, amber, red — and neutral with no history (S-100, S-101). */
const BAND_TONES: Readonly<Record<FailureMark['band'], string>> = {
  low: 'border-success/40 bg-success/10 text-success',
  medium: 'border-warning/40 bg-warning/15 text-warning',
  high: 'border-destructive/40 bg-destructive/10 text-destructive',
  none: 'border-border bg-muted text-muted-foreground',
};

/** What the history says of the step: its numbers in the colour of its band, the rest in the tooltip. */
function FailureBadge({ mark }: { readonly mark: FailureMark }): React.JSX.Element {
  return (
    <span
      className={cn(
        'ml-auto shrink-0 rounded-full border px-1.5 text-ui-xs',
        BAND_TONES[mark.band],
      )}
      title={mark.tip}
      data-band={mark.band}
    >
      {mark.text}
    </span>
  );
}

/** A failure the test made on purpose: its own icon and word, never the look of a real one (S-72). */
function SimulatedBadge(): React.JSX.Element {
  const { t } = useTranslation();
  return (
    <span
      className="ml-auto flex shrink-0 items-center gap-1 text-ui-xs text-warning"
      data-simulated
    >
      <FlaskConical aria-hidden className="size-3.5" />
      {t('workflowFlow.node.simulated')}
    </span>
  );
}

/** The mark of a step in a comparison: its icon and its word, in its colour (plan 41, S-43). */
function MarkBadge({ mark }: { readonly mark: ChangeMark }): React.JSX.Element {
  const { t } = useTranslation();
  const { icon: Icon, key, tone } = MARK_LOOKS[mark];
  return (
    <span
      className={cn('ml-auto flex shrink-0 items-center gap-1 text-ui-xs', tone)}
      data-mark={mark}
    >
      <Icon aria-hidden className="size-3.5" />
      {t(key)}
    </span>
  );
}

/** The name a screen reader hears: the step, its kind and — in a run — its state. */
function useLabel(data: FlowNodeData): { name: string; label: string; kind: string } {
  const { t } = useTranslation();
  const kind = t(KIND_LOOKS[data.node.kind].key);
  const name = nodeName(data.node, kind);
  const word = wordOf(data);
  const label =
    word === null
      ? t('workflowFlow.node.label', { name, kind })
      : t('workflowFlow.node.labelState', { name, kind, state: t(word) });
  return { name, label, kind };
}

/**
 * The tooltip of a node: its whole name, its whole description (plan 40, S-74) and the messages of its
 * errors (plan 39, S-66, S-68).
 */
function tipOf(t: TFunction, name: string, node: WorkflowGraphNode): string {
  return [
    name,
    ...(node.description === null || node.description === undefined ? [] : [node.description]),
    ...node.errors.map((issue) => t(issue.messageKey, issue.params)),
  ].join('\n');
}

/** The handle of a link — drawn always, so the edges have their ends; seen only where linking is on. */
function Link({
  type,
  on,
  across,
}: {
  readonly type: 'source' | 'target';
  readonly on: boolean;
  /** The drawing flows right: links leave on the right and come in on the left (plan 40, D-05). */
  readonly across: boolean;
}) {
  const sides = across ? [Position.Left, Position.Right] : [Position.Top, Position.Bottom];
  return (
    <Handle
      type={type}
      position={(type === 'target' ? sides[0] : sides[1]) as Position}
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

/** What a node says under its name: its description when it has one (plan 40, D-04), its kind else. */
function Subtitle({
  node,
  kind,
}: {
  readonly node: WorkflowGraphNode;
  readonly kind: string;
}): React.JSX.Element | null {
  if (node.name === '') {
    return null;
  }
  const description = node.description ?? null;
  return description === null || description === '' ? (
    <span className="truncate text-ui-xs text-muted-foreground">{kind}</span>
  ) : (
    <span className="line-clamp-2 text-ui-xs text-muted-foreground">{description}</span>
  );
}

/**
 * What a node shows inside, by the zoom (plan 40, B-21; D-15): all of it near; afar, its icon and
 * name; farther, only its name on the band of its category. Its accessible name is always the whole.
 */
function NodeBody({
  data,
  name,
  kind,
}: {
  readonly data: FlowNodeData;
  readonly name: string;
  readonly kind: string;
}): React.JSX.Element {
  const { t } = useTranslation();
  const form: NodeForm = nodeFormAt(useViewport().zoom);
  const { node } = data;
  const KindIcon = KIND_LOOKS[node.kind].icon;
  const round = KIND_LOOKS[node.kind].shape === 'round';
  return (
    <>
      <div
        className="flex min-w-0 flex-1 items-center gap-2"
        data-form={form}
        title={tipOf(t, name, node)}
      >
        {form !== 'strip' && (
          <span
            className={cn(
              'flex size-7 shrink-0 items-center justify-center rounded',
              CATEGORY_LOOKS[categoryOf(node.kind)].tile,
            )}
          >
            <KindIcon aria-hidden className="size-4" />
          </span>
        )}
        {round ? (
          // A round node — the end, a failure — is its icon; its word still read and hovered.
          <span className="sr-only">{name}</span>
        ) : (
          <span className="flex min-w-0 flex-1 flex-col">
            {data.renaming === true ? (
              <RenameField
                name={node.name}
                onDone={(value) => {
                  data.onRenamed?.(node.id, value);
                }}
              />
            ) : (
              <span
                className={cn('truncate font-ui-strong', data.mark === 'removed' && 'line-through')}
              >
                {name}
              </span>
            )}
            {form === 'full' && <Subtitle node={node} kind={kind} />}
          </span>
        )}
        <ErrorCount count={node.errors.length} className="ml-auto shrink-0" />
      </div>
      {form !== 'strip' && <NodeNotes data={data} />}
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
  const { name, label, kind } = useLabel(data);
  const [menuAsks, setMenuAsks] = useState(0);
  const askMenu = (): void => {
    setMenuAsks((count) => count + 1);
  };

  return (
    <div className="group relative h-full w-full">
      <div
        {...controlOf(data, label)}
        data-node={node.id}
        data-kind={node.kind}
        data-state={data.state ?? undefined}
        aria-current={data.current ? 'step' : undefined}
        style={{ pointerEvents: 'all' }}
        {...handlersOf(data, askMenu)}
        className={cn(classesOf(data), data.menu !== undefined && 'pr-8')}
      >
        <Link type="target" on={data.connectable} across={data.direction === 'right'} />
        <NodeBody data={data} name={name} kind={kind} />
        {data.state !== null && (
          <StateBadge state={data.state} visits={data.visits} className="ml-auto" />
        )}
        {data.mark !== undefined && <MarkBadge mark={data.mark} />}
        {data.simulated === true && <SimulatedBadge />}
        {data.failure !== undefined && <FailureBadge mark={data.failure} />}
        {data.current && (
          <span className="rounded bg-primary px-1 text-primary-foreground">
            {t('workflowFlow.node.here')}
          </span>
        )}
        <Link type="source" on={data.connectable} across={data.direction === 'right'} />
      </div>
      {data.menu !== undefined && (
        // Beside the node, never inside it: a control inside a control is none (axe, plan 40).
        <div className="absolute top-1.5 right-1.5">
          <NodeMenu
            name={name}
            items={data.menu}
            opener={{ count: menuAsks }}
            visible={data.chosen}
          />
        </div>
      )}
    </div>
  );
}
